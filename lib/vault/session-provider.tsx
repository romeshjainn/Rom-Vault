"use client";

import { createContext, use, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { coarseDevice } from "@/lib/sharing/device";
import { createClient } from "@/lib/supabase/client";
import { subscribeOfflineEnabled } from "@/lib/sync/offline-flag";
import { forgetOfflineUser, isAuthUnreachable, readOfflineUser, rememberOfflineUser } from "@/lib/vault/offline-identity";
import { createAutoLock } from "./auto-lock";
import { createAttemptLimiter } from "./backoff";
import { isPasswordHandoffReady } from "@/lib/auth/password-handoff";
import { notifySessionEnded } from "@/lib/auth/session-signal";
import { QUERY_KEYS } from "@/lib/query/keys";
import { invalidateQueries } from "@/lib/query/query-cache";
import { createNativeBiometricStore } from "./biometric-store";
import { createPasskeyBiometricStore } from "./passkey-store";
import { createIdbDeviceKeyStore } from "./device-key-store";
import { createSupabaseKeyringRepo, type KeyringRepo } from "./keyring";
import { createIdbKeyringCache, isOfflineEnabled, type KeyringCache } from "./keyring-cache";
import { recentKeyringLoad, shareKeyringLoads, subscribeKeyringChange } from "./keyring-signal";
import { watchKeyring } from "./keyring-watch";
import {
  getLockPreferencesSnapshot,
  getServerLockPreferences,
  isStayUnlocked,
  readBiometricHint,
  readLockPreferences,
  setBiometricHint,
  setAutoLockMinutes,
  setHideGraceSeconds,
  setLockOnHide,
  setStayUnlocked,
  subscribeLockPreferences,
} from "./preferences";
import {
  createVaultSessionCore,
  type KeyringCheck,
  type LockReason,
  type VaultSecurityEvent,
  type VaultSessionCore,
  type VaultSessionState,
} from "./session-core";
import { createBroadcastLockChannel, createVaultSessionController, type LockChannel, type VaultSessionController } from "./session-controller";

export type VaultSession = VaultSessionState &
  Pick<
    VaultSessionCore,
    "getVaultKey" | "deriveSubkey" | "biometricStatus" | "unlockWithBiometric" | "setup" | "unlock" | "unlockWithRecovery" | "changeMasterPassword" | "regenerateRecoveryKey" | "confirmVaultKey"
  > & {
    enableBiometric: (password: string) => Promise<void>;
    disableBiometric: () => Promise<void>;
    lock: () => void;
    lockAndWipe: () => Promise<void>;
    verifyKeyring: () => Promise<KeyringCheck>;
    retry: () => Promise<void>;
    onLock: (listener: (reason: LockReason) => void) => () => void;
    autoLockMinutes: number;
    setAutoLockMinutes: (minutes: number) => void;
    lockOnHide: boolean;
    setLockOnHide: (enabled: boolean) => void;
    hideGraceSeconds: number;
    setHideGraceSeconds: (seconds: number) => void;
    stayUnlocked: boolean;
    setStayUnlocked: (enabled: boolean) => void;
  };

const UNLOCK_CHECK_REUSE_MS = 5_000;

const VaultSessionContext = createContext<VaultSession | null>(null);

type VaultSessionProviderProps = {
  children: React.ReactNode;
  userId?: string;
  repo?: KeyringRepo;
  cache?: KeyringCache | null;
};

function safeLocalStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function createPreferenceLockChannel(): LockChannel | null {
  const channel = createBroadcastLockChannel();
  if (!channel) return null;
  return {
    ...channel,
    subscribe: (listener) =>
      channel.subscribe((userId, reason) => {
        const prefs = readLockPreferences();
        if (reason === "idle" && prefs.autoLockMinutes === 0) return;
        if (reason === "hidden" && !prefs.lockOnHide) return;
        listener(userId, reason);
      }),
  };
}

async function recordSecurityEvent(kind: VaultSecurityEvent) {
  const supabase = createClient();
  if (typeof supabase.rpc !== "function") return;
  const device = coarseDevice(typeof navigator === "undefined" ? null : navigator.userAgent).slice(0, 64);
  await supabase.rpc("record_security_event", { p_kind: kind, p_device: device });
  invalidateQueries(QUERY_KEYS.securityOverview);
}

const SESSION_WAIT_MS = 3_000;

export function VaultSessionProvider({ children, userId: userIdProp, repo, cache }: VaultSessionProviderProps) {
  const [controller] = useState<VaultSessionController>(() =>
    createVaultSessionController({
      channel: typeof window === "undefined" ? null : createPreferenceLockChannel(),
      createCore: (userId) =>
        createVaultSessionCore({
          userId,
          repo: repo ?? shareKeyringLoads(createSupabaseKeyringRepo(createClient())),
          cache: cache === undefined ? createIdbKeyringCache() : cache,
          deviceKeys: createIdbDeviceKeyStore(),
          biometric: createNativeBiometricStore() ?? createPasskeyBiometricStore(),
          wantsBiometric: readBiometricHint,
          isStayUnlocked: () => isStayUnlocked(),
          canRestoreDeviceKey: () => !isPasswordHandoffReady(),
          limiter: createAttemptLimiter({ storage: safeLocalStorage() }),
          isOfflineEnabled: () => isOfflineEnabled(),
          recordEvent: recordSecurityEvent,
        }),
    }),
  );
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const prefs = useSyncExternalStore(subscribeLockPreferences, getLockPreferencesSnapshot, getServerLockPreferences);
  const stayUnlocked = useSyncExternalStore(subscribeLockPreferences, isStayUnlocked, () => false);

  useEffect(() => {
    if (userIdProp) {
      controller.setUser(userIdProp);
      return () => controller.setUser(undefined);
    }
    let active = true;
    const supabase = createClient();
    const signedIn = (userId: string) => {
      rememberOfflineUser(userId);
      controller.setUser(userId);
    };
    const withoutSession = (error: unknown) => controller.setUser(isAuthUnreachable(error) ? readOfflineUser() : null);
    const applySavedUser = () => {
      const offlineUser = readOfflineUser();
      if (active && offlineUser && !controller.getSnapshot().userId) controller.setUser(offlineUser);
    };
    if (readBiometricHint()) applySavedUser();
    const slowSession = setTimeout(applySavedUser, navigator.onLine === false ? 0 : SESSION_WAIT_MS);
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        clearTimeout(slowSession);
        if (!active) return;
        if (data.session) signedIn(data.session.user.id);
        else withoutSession(error);
      })
      .catch((error: unknown) => {
        clearTimeout(slowSession);
        if (active) withoutSession(error);
      });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (session) {
        signedIn(session.user.id);
        return;
      }
      if (event === "INITIAL_SESSION") return;
      if (event === "SIGNED_OUT") {
        forgetOfflineUser();
        void controller.lockAndWipe();
      }
      controller.setUser(null);
    });
    const unsubscribeOffline = subscribeOfflineEnabled((enabled) => {
      const userId = controller.getSnapshot().userId;
      if (enabled && userId) {
        rememberOfflineUser(userId);
        void controller.verifyKeyring();
      } else {
        forgetOfflineUser();
      }
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
      clearTimeout(slowSession);
      unsubscribeOffline();
      controller.setUser(undefined);
    };
  }, [controller, userIdProp]);

  const unlocked = state.status === "unlocked";
  useEffect(() => {
    if (!unlocked) return;
    const autoLock = createAutoLock({
      idleMs: prefs.autoLockMinutes * 60_000,
      lockOnHide: prefs.lockOnHide,
      hideGraceMs: prefs.hideGraceSeconds * 1000,
      onLock: (reason) => controller.lock(reason),
    });
    return () => autoLock.dispose();
  }, [controller, unlocked, prefs.autoLockMinutes, prefs.lockOnHide, prefs.hideGraceSeconds]);

  const userId = state.userId;
  const offlineMode = useSyncExternalStore(subscribeOfflineEnabled, () => isOfflineEnabled(), () => false);
  useEffect(() => {
    if (!unlocked || !userId) return;
    if (offlineMode) {
      return subscribeKeyringChange(userId, () => {
        void controller.verifyKeyring().then((check) => check === "signed_out" && notifySessionEnded("ended"));
      });
    }
    const unlockedAt = Date.now();
    let first = true;
    const verify = async () => {
      const initial = first;
      first = false;
      if (initial && (await recentKeyringLoad(userId, unlockedAt - UNLOCK_CHECK_REUSE_MS))) return;
      if ((await controller.verifyKeyring()) === "signed_out") notifySessionEnded("ended");
    };
    return watchKeyring({
      check: () => void verify(),
      subscribeRemote: (onChange) => subscribeKeyringChange(userId, onChange),
    });
  }, [controller, unlocked, userId, offlineMode]);

  useEffect(() => {
    const onOnline = () => void controller.refresh();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [controller]);

  const value = useMemo<VaultSession>(
    () => ({
      ...state,
      getVaultKey: controller.getVaultKey,
      deriveSubkey: controller.deriveSubkey,
      setup: controller.setup,
      unlock: controller.unlock,
      unlockWithRecovery: controller.unlockWithRecovery,
      biometricStatus: controller.biometricStatus,
      unlockWithBiometric: controller.unlockWithBiometric,
      enableBiometric: async (password) => {
        await controller.enableBiometric(password);
        setBiometricHint(true);
      },
      disableBiometric: async () => {
        setBiometricHint(false);
        await controller.disableBiometric();
      },
      changeMasterPassword: controller.changeMasterPassword,
      regenerateRecoveryKey: controller.regenerateRecoveryKey,
      confirmVaultKey: controller.confirmVaultKey,
      lock: () => controller.lock("manual"),
      lockAndWipe: controller.lockAndWipe,
      verifyKeyring: controller.verifyKeyring,
      retry: controller.refresh,
      onLock: controller.onLock,
      autoLockMinutes: prefs.autoLockMinutes,
      setAutoLockMinutes: (minutes) => {
        setAutoLockMinutes(minutes);
        void (isStayUnlocked() ? controller.saveDeviceKey() : controller.forgetDeviceKey());
      },
      lockOnHide: prefs.lockOnHide,
      setLockOnHide: (enabled) => {
        setLockOnHide(enabled);
        void (isStayUnlocked() ? controller.saveDeviceKey() : controller.forgetDeviceKey());
      },
      hideGraceSeconds: prefs.hideGraceSeconds,
      setHideGraceSeconds,
      stayUnlocked,
      setStayUnlocked: (enabled) => {
        setStayUnlocked(enabled);
        void (isStayUnlocked() ? controller.saveDeviceKey() : controller.forgetDeviceKey());
      },
    }),
    [controller, state, prefs, stayUnlocked],
  );

  return <VaultSessionContext value={value}>{children}</VaultSessionContext>;
}

export function useVaultSession(): VaultSession {
  const session = use(VaultSessionContext);
  if (!session) throw new Error("useVaultSession must be used inside VaultSessionProvider");
  return session;
}
