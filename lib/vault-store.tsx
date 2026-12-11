"use client";

import { createContext, use, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import type { ItemRef, Preferences, Profile, Share, Transaction } from "@/lib/types";
import { nowIso, newId } from "@/lib/format";
import { byId } from "@/lib/selectors";
import { isNativeAndroid } from "@/lib/sms/native";
import { isMoneyCollection, planMoneySave, withPending, withPendingItem, type BalanceEdit, type MoneyItem } from "@/lib/transactions/balance";
import { createPendingQueue, type PendingQueue, type PendingStorage } from "@/lib/transactions/pending-store";
import { syncPendingTransactions, type PendingSyncResult } from "@/lib/transactions/sync-pending";
import { createClient } from "@/lib/supabase/client";
import { createSyncEngine, type SyncEngine } from "@/lib/sync/engine";
import { getOfflineEnabled, subscribeOfflineEnabled } from "@/lib/sync/offline-flag";
import { createEncryptedPersister } from "@/lib/query/persist";
import { createQueryCache, type QueryCache } from "@/lib/query/query-cache";
import { QueryCacheProvider } from "@/lib/query/use-query";
import { recentKeyringLoad } from "@/lib/vault/keyring-signal";
import { clearCachedKeyring } from "@/lib/vault/keyring-cache";
import { notifySessionEnded } from "@/lib/auth/session-signal";
import { useVaultSession } from "@/lib/vault/session-provider";
import { resetShownAmounts } from "@/lib/show-amounts";
import { PersonalDetailsContext } from "@/lib/personal/context";
import { buildPersonalDetails } from "@/lib/personal/details";
import { createShareLink, revokeShareLink, ShareRequestError } from "@/lib/sharing/client";
import { deleteAttachment, storeEncryptedAttachment } from "@/lib/files/attachments";
import { attachmentCacheFromSyncEngine, uploadQueueFromSyncEngine } from "@/lib/files/cache";
import { createShareAttachmentFetcher } from "@/components/shared/share-attachments";
import {
  createVaultStore,
  emptyVaultState,
  type CollectionKey,
  type ItemMeta,
  type ItemOf,
  type NewShare,
  type StoreEngine,
  type VaultAccount,
  type VaultState,
  type VaultStore,
  type VaultStoreServices,
  type VaultStoreSnapshot,
} from "@/lib/vault-store-core";

export type { CollectionKey, Collections, ConflictNotice, ItemMeta, ItemOf, NewShare, VaultAccount, VaultState } from "@/lib/vault-store-core";

type VaultActions = {
  save: <K extends CollectionKey>(key: K, item: ItemOf<K>, edit?: BalanceEdit) => void;
  reveal: <K extends CollectionKey>(key: K, id: string) => Promise<ItemOf<K> | null>;
  remove: <K extends CollectionKey>(key: K, id: string) => () => void;
  discardAttachments: (ids: string[]) => Promise<number>;
  createShare: (input: NewShare) => Promise<Share>;
  revokeShare: (linkId: string) => Promise<void>;
  updateProfile: (patch: Partial<Profile>) => void;
  setPreference: <P extends keyof Preferences>(key: P, value: Preferences[P]) => void;
  eraseAll: () => Promise<void>;
  flush: () => Promise<VaultState | null>;
  markAccessed: (key: CollectionKey, id: string) => void;
  link: (owner: ItemRef, refs: ItemRef[]) => number;
  unlink: (a: ItemRef, b: ItemRef) => () => void;
};

type VaultContextValue = VaultState & { actions: VaultActions };

export type VaultSync = {
  phase: VaultStoreSnapshot["phase"];
  status: VaultStoreSnapshot["sync"];
  undecryptable: number;
  localError: string | null;
  conflicts: number;
  recentConflicts: VaultStoreSnapshot["recentConflicts"];
  sessionEnded: boolean;
  syncNow: () => Promise<void>;
  retry: () => Promise<void>;
  engine: SyncEngine | null;
  userId: string;
};

export type VaultProviderDeps = {
  userId: string;
  getVaultKey: () => CryptoKey;
  createEngine: () => StoreEngine;
  createServices: (engine: StoreEngine) => VaultStoreServices;
  loadAccount?: (apply: (account: Omit<VaultAccount, "userId">) => void) => () => void;
  native?: boolean;
  pendingStorage?: PendingStorage;
};

type Mounted = { store: VaultStore; engine: StoreEngine; queries: QueryCache; pending: PendingQueue | null };

function createSlot() {
  let current: Mounted | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set(next: Mounted | null) {
      current = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

function isSyncEngine(engine: StoreEngine | undefined): engine is SyncEngine {
  return Boolean(engine && "setOfflineEnabled" in engine && "cacheAttachment" in engine);
}

const VaultContext = createContext<VaultContextValue | null>(null);
type VaultInternal = {
  snapshot: VaultStoreSnapshot;
  store: VaultStore | null;
  engine: SyncEngine | null;
  pending: PendingQueue | null;
  pendingEntries: readonly Transaction[];
};

const VaultSnapshotContext = createContext<VaultInternal | null>(null);
const nullSnapshot = () => null;
const noPending: readonly Transaction[] = [];
const noPendingSnapshot = () => noPending;

function loadingSnapshot(userId: string): VaultStoreSnapshot {
  return {
    phase: "loading",
    state: emptyVaultState(userId),
    meta: {},
    sync: { state: "idle", pending: 0, failed: 0, offlineReady: false },
    account: { userId },
    undecryptable: 0,
    localError: null,
    conflicts: 0,
    recentConflicts: [],
    sessionEnded: false,
  };
}

const noopSubscribe = () => () => {};

function useDefaultDeps(): VaultProviderDeps {
  const session = useVaultSession();
  const userId = session.userId ?? "";
  const { getVaultKey } = session;
  return useMemo(() => {
    const supabase = createClient();
    return {
      userId,
      getVaultKey,
      native: isNativeAndroid(),
      createEngine: () =>
        createSyncEngine({
          userId,
          supabase,
          offlineEnabled: getOfflineEnabled(),
          persistMirror: true,
          recentKeyring: (since) => recentKeyringLoad(userId, since),
          uploadQueued: (upload) => storeEncryptedAttachment({ ...upload, userId, supabase }),
        }),
      createServices: (engine) => ({
        createShareLink: ({ documents, expiresAt, allowDownload, maxViews, password }) =>
          createShareLink({
            supabase,
            userId,
            documents,
            fetchAttachment: createShareAttachmentFetcher({ supabase, userId, vaultKey: getVaultKey() }),
            expiresAt,
            allowDownload,
            maxViews,
            password,
          }),
        revokeShareLink: async (id) => {
          try {
            await revokeShareLink(id);
          } catch (error) {
            if (!(error instanceof ShareRequestError && error.code === "not_found")) throw error;
          }
        },
        deleteAttachment: (attachmentId) =>
          deleteAttachment({
            supabase,
            userId,
            attachmentId,
            cache: isSyncEngine(engine) ? attachmentCacheFromSyncEngine(engine) : null,
            queue: isSyncEngine(engine) ? uploadQueueFromSyncEngine(engine) : null,
          }),
        pendingDeletes: isSyncEngine(engine)
          ? { read: () => engine.pendingAttachmentDeletes(), write: (ids) => engine.setPendingAttachmentDeletes(ids) }
          : undefined,
      }),
      loadAccount: (apply) => {
        let active = true;
        const fromUser = (user: { created_at?: string } | null | undefined) => {
          if (!active || !user) return;
          apply({ createdAt: user.created_at ?? null });
        };
        supabase.auth
          .getSession()
          .then(({ data }) => fromUser(data.session?.user))
          .catch(() => undefined);
        const { data } = supabase.auth.onAuthStateChange((_event, authSession) => fromUser(authSession?.user));
        return () => {
          active = false;
          data.subscription.unsubscribe();
        };
      },
    };
  }, [userId, getVaultKey]);
}

export function VaultProvider({ children }: { children: React.ReactNode }) {
  const deps = useDefaultDeps();
  const { onLock } = useVaultSession();
  useEffect(() => onLock(resetShownAmounts), [onLock]);
  return (
    <VaultStoreProvider deps={deps} onLock={onLock}>
      {children}
    </VaultStoreProvider>
  );
}

type VaultStoreProviderProps = {
  deps: VaultProviderDeps;
  children: React.ReactNode;
  onLock?: (listener: () => void) => () => void;
};

export function VaultStoreProvider({ deps, children, onLock }: VaultStoreProviderProps) {
  const [slot] = useState(createSlot);
  const mounted = useSyncExternalStore(slot.subscribe, slot.get, nullSnapshot);
  const store = mounted?.store ?? null;
  const pending = mounted?.pending ?? null;
  const fullEngine = isSyncEngine(mounted?.engine) ? mounted.engine : null;

  useEffect(() => {
    if (!deps.userId) return;
    let vaultKey: CryptoKey;
    try {
      vaultKey = deps.getVaultKey();
    } catch {
      return;
    }
    const engine = deps.createEngine();
    const created = createVaultStore({
      userId: deps.userId,
      vaultKey,
      engine,
      services: deps.createServices(engine),
      onError: (message) => toast.error(message),
    });
    const queries = createQueryCache({
      persister: isSyncEngine(engine) ? createEncryptedPersister({ storage: engine, userId: deps.userId, vaultKey }) : null,
    });
    const stopAccount = deps.loadAccount?.((account) => created.setAccount(account));
    const stopLock = onLock?.(() => {
      queries.dispose();
      void created.dispose();
    });
    const stopReset = isSyncEngine(engine)
      ? engine.onSecurityReset((reason) => {
          void queries.clear();
          if (reason !== "session_revoked") return;
          created.endSession();
          notifySessionEnded("ended");
        })
      : undefined;
    const stopOffline = isSyncEngine(engine)
      ? subscribeOfflineEnabled((enabled) => {
          if (engine.offlineEnabled === enabled) return;
          void engine.setOfflineEnabled(enabled).catch(() => undefined);
          if (!enabled) void clearCachedKeyring(deps.userId).catch(() => undefined);
        })
      : undefined;
    const pending = deps.native ? createPendingQueue({ userId: deps.userId, vaultKey, storage: deps.pendingStorage }) : null;
    void pending?.load().catch(() => toast.error("Pending transaction records couldn't be read on this device."));
    slot.set({ store: created, engine, queries, pending });
    void created.hydrate();
    return () => {
      stopAccount?.();
      stopLock?.();
      stopOffline?.();
      stopReset?.();
      slot.set(null);
      queries.dispose();
      void created.dispose();
    };
  }, [deps, onLock, slot]);

  const fallback = useMemo(() => loadingSnapshot(deps.userId), [deps.userId]);
  const snapshot = useSyncExternalStore(
    store ? store.subscribe : noopSubscribe,
    store ? store.getSnapshot : () => fallback,
    () => fallback
  );

  const pendingEntries = useSyncExternalStore(pending ? pending.subscribe : noopSubscribe, pending ? pending.entries : noPendingSnapshot, noPendingSnapshot);

  const actions = useMemo<VaultActions>(() => {
    const locked = () => Promise.reject(new Error("Your vault is locked. Unlock it and try again."));
    const save = <K extends CollectionKey>(key: K, item: ItemOf<K>, edit?: BalanceEdit) => {
      if (!store) return;
      if (!isMoneyCollection(key)) return store.save(key, item);
      const base = byId(store.getSnapshot().state[key] as MoneyItem[], item.id);
      const shown = base && withPendingItem(key, base, pending?.entries() ?? noPending);
      const plan = planMoneySave({ collection: key, item: item as MoneyItem, base, shown, native: Boolean(pending), edit, id: newId("txn"), at: nowIso() });
      if (plan.save) store.save(key, plan.save as ItemOf<K>);
      if (!plan.entry) return;
      if (!pending) return store.save("transactions", plan.entry);
      void pending.add(plan.entry).catch(() => toast.error("That change couldn't be saved on this device. Try again."));
    };
    return {
      save,
      reveal: (key, id) => (store ? store.reveal(key, id) : locked()),
      remove: (key, id) => store?.remove(key, id) ?? (() => undefined),
      discardAttachments: (ids) => (store ? store.discardAttachments(ids) : locked()),
      createShare: (input) => (store ? store.createShare(input) : locked()),
      revokeShare: (id) => (store ? store.revokeShare(id) : locked()),
      updateProfile: (patch) => store?.updateProfile(patch),
      setPreference: (key, value) => store?.setPreference(key, value),
      eraseAll: () => (store ? store.eraseAll() : locked()),
      flush: async () => {
        await store?.flush();
        return store?.getSnapshot().state ?? null;
      },
      markAccessed: (key, id) => store?.markAccessed(key, id),
      link: (owner, refs) => store?.link(owner, refs) ?? 0,
      unlink: (a, b) => store?.unlink(a, b) ?? (() => undefined),
    };
  }, [store, pending]);

  const value = useMemo<VaultContextValue>(() => ({ ...withPending(snapshot.state, pendingEntries), actions }), [snapshot.state, pendingEntries, actions]);
  const { profile, contacts, documents } = snapshot.state;
  const personal = useMemo(() => buildPersonalDetails({ profile, contacts, documents }), [profile, contacts, documents]);
  const internal = useMemo(() => ({ snapshot, store, engine: fullEngine, pending, pendingEntries }), [snapshot, store, fullEngine, pending, pendingEntries]);

  return (
    <VaultSnapshotContext value={internal}>
      <VaultContext value={value}>
        <PersonalDetailsContext value={personal}>
          <QueryCacheProvider cache={mounted?.queries ?? null}>{children}</QueryCacheProvider>
        </PersonalDetailsContext>
      </VaultContext>
    </VaultSnapshotContext>
  );
}

export function useVault() {
  const value = use(VaultContext);
  if (!value) throw new Error("useVault must be used inside VaultProvider");
  return value;
}

function useVaultInternal() {
  const value = use(VaultSnapshotContext);
  if (!value) throw new Error("useVaultSync must be used inside VaultProvider");
  return value;
}

export function useVaultSync(): VaultSync {
  const { snapshot, store, engine } = useVaultInternal();
  return useMemo(
    () => ({
      phase: snapshot.phase,
      status: snapshot.sync,
      undecryptable: snapshot.undecryptable,
      localError: snapshot.localError,
      conflicts: snapshot.conflicts,
      recentConflicts: snapshot.recentConflicts,
      sessionEnded: snapshot.sessionEnded,
      syncNow: async () => {
        if (engine) await engine.syncNow();
        else if (store) await store.retry();
      },
      retry: async () => {
        await store?.retry();
      },
      engine,
      userId: snapshot.account.userId,
    }),
    [snapshot, store, engine]
  );
}

export function useOptionalSyncEngine(): SyncEngine | null {
  return use(VaultSnapshotContext)?.engine ?? null;
}

export function useItemMeta(): Readonly<Record<string, ItemMeta>> {
  return useVaultInternal().snapshot.meta;
}

export function useTrackAccess(key: CollectionKey, id: string | null | undefined, active = true) {
  const { actions } = useVault();
  const { phase } = useVaultInternal().snapshot;
  useEffect(() => {
    if (active && id && phase === "ready") actions.markAccessed(key, id);
  }, [actions, key, id, active, phase]);
}

export function useVaultBase() {
  const { snapshot, store } = useVaultInternal();
  return useMemo(
    () => ({
      state: snapshot.state,
      save: <K extends CollectionKey>(key: K, item: ItemOf<K>) => store?.save(key, item),
    }),
    [snapshot.state, store]
  );
}

export type PendingTransactions = {
  available: boolean;
  entries: readonly Transaction[];
  syncing: boolean;
  sync: () => Promise<PendingSyncResult>;
};

const OFFLINE_SYNC = "You're offline. Connect to the internet and try again.";

export function usePendingTransactions(): PendingTransactions {
  const { store, engine, pending, pendingEntries } = useVaultInternal();
  const [syncing, setSyncing] = useState(false);
  const running = useRef(false);
  return {
    available: Boolean(pending),
    entries: pendingEntries,
    syncing,
    sync: async () => {
      if (!store || !pending || running.current) return { synced: 0, skipped: 0 };
      running.current = true;
      setSyncing(true);
      const reach = async () => {
        if (!engine) return;
        const status = await engine.syncNow();
        if (status.state === "offline") throw new Error(OFFLINE_SYNC);
      };
      try {
        return await syncPendingTransactions({
          queue: pending,
          pull: reach,
          state: () => store.getSnapshot().state,
          save: (collection, item) => store.save(collection, item as ItemOf<typeof collection>),
          saveLog: (entry) => store.save("transactions", entry),
          flush: () => store.flush(),
          push: () => reach().catch(() => undefined),
        });
      } finally {
        running.current = false;
        setSyncing(false);
      }
    },
  };
}
