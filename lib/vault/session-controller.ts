import { VaultSessionError } from "./errors";
import type { KeyringCheck, LockReason, VaultSessionCore, VaultSessionState } from "./session-core";

export type LockChannel = {
  post(userId: string, reason?: LockReason): void;
  subscribe(listener: (userId: string, reason: LockReason | null) => void): () => void;
  close(): void;
};

const PEER_REASONS: readonly LockReason[] = ["manual", "idle", "hidden", "signed_out", "password_changed", "key_changed"];

function peerReason(value: unknown): LockReason | null {
  return typeof value === "string" && (PEER_REASONS as readonly string[]).includes(value) ? (value as LockReason) : null;
}

export type VaultSessionController = {
  getSnapshot(): VaultSessionState;
  subscribe(listener: () => void): () => void;
  setUser(userId: string | null | undefined): void;
  onLock(listener: (reason: LockReason) => void): () => void;
  refresh(): Promise<void>;
  verifyKeyring(): Promise<KeyringCheck>;
  lockAndWipe(): Promise<void>;
  getVaultKey(): CryptoKey;
  deriveSubkey: VaultSessionCore["deriveSubkey"];
  setup: VaultSessionCore["setup"];
  unlock: VaultSessionCore["unlock"];
  unlockWithRecovery: VaultSessionCore["unlockWithRecovery"];
  changeMasterPassword: VaultSessionCore["changeMasterPassword"];
  regenerateRecoveryKey: VaultSessionCore["regenerateRecoveryKey"];
  confirmVaultKey: VaultSessionCore["confirmVaultKey"];
  saveDeviceKey(): Promise<void>;
  forgetDeviceKey(): Promise<void>;
  biometricStatus: VaultSessionCore["biometricStatus"];
  enableBiometric: VaultSessionCore["enableBiometric"];
  disableBiometric: VaultSessionCore["disableBiometric"];
  unlockWithBiometric: VaultSessionCore["unlockWithBiometric"];
  lock(reason?: LockReason): void;
};

export const BROADCAST_CHANNEL_NAME = "vault-session";

export function createBroadcastLockChannel(): LockChannel | null {
  if (typeof BroadcastChannel === "undefined") return null;
  const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
  return {
    post(userId, reason) {
      try {
        channel.postMessage(reason ? { type: "lock", userId, reason } : { type: "lock", userId });
      } catch {}
    },
    subscribe(listener) {
      const onMessage = (event: MessageEvent) => {
        const data = event.data as { type?: unknown; userId?: unknown; reason?: unknown } | null;
        if (data && data.type === "lock" && typeof data.userId === "string") listener(data.userId, peerReason(data.reason));
      };
      channel.addEventListener("message", onMessage);
      return () => channel.removeEventListener("message", onMessage);
    },
    close() {
      channel.close();
    },
  };
}

function emptyState(loadError: VaultSessionState["loadError"]): VaultSessionState {
  return {
    status: "loading",
    userId: null,
    loadError,
    keyringSource: null,
    hasRecoveryKey: false,
    unlockRetryAt: null,
    lockNotice: null,
  };
}

const RESOLVING = emptyState(null);
const SIGNED_OUT = emptyState("signed_out");

export function createVaultSessionController(options: {
  createCore: (userId: string) => VaultSessionCore;
  channel?: LockChannel | null;
}): VaultSessionController {
  let core: VaultSessionCore | null = null;
  let detach: (() => void) | null = null;
  let snapshot: VaultSessionState = RESOLVING;
  let channelUnsubscribe: (() => void) | null = null;
  const listeners = new Set<() => void>();
  const lockListeners = new Set<(reason: LockReason) => void>();
  const channel = options.channel ?? null;

  function emit(next: VaultSessionState) {
    snapshot = next;
    for (const listener of [...listeners]) listener();
  }

  function release() {
    if (!core) return;
    const current = core;
    core = null;
    current.dispose();
    detach?.();
    detach = null;
    channelUnsubscribe?.();
    channelUnsubscribe = null;
  }

  function requireCore(): VaultSessionCore {
    if (!core) throw new VaultSessionError("not_ready");
    return core;
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setUser(userId) {
      if (userId && core && core.getState().userId === userId) return;
      release();
      if (!userId) {
        emit(userId === null ? SIGNED_OUT : RESOLVING);
        return;
      }
      const next = options.createCore(userId);
      core = next;
      const offState = next.subscribe(() => {
        if (core === next) emit(next.getState());
      });
      const offLock = next.onLock((reason) => {
        for (const listener of [...lockListeners]) {
          try {
            listener(reason);
          } catch {}
        }
        if (reason !== "remote" && reason !== "disposed") channel?.post(userId, reason);
      });
      detach = () => {
        offState();
        offLock();
      };
      channelUnsubscribe = channel?.subscribe((lockedUserId, reason) => {
        if (lockedUserId === userId && core === next) next.handlePeerLock(reason);
      }) ?? null;
      emit(next.getState());
      void next.load();
    },
    onLock(listener) {
      lockListeners.add(listener);
      return () => lockListeners.delete(listener);
    },
    async refresh() {
      const current = core;
      if (!current || current.getState().status === "unlocked") return;
      await current.load();
    },
    async verifyKeyring() {
      return core ? core.verifyKeyring() : "unavailable";
    },
    async lockAndWipe() {
      await core?.lockAndWipe();
    },
    getVaultKey: () => requireCore().getVaultKey(),
    deriveSubkey: (info, algorithm, usages) => requireCore().deriveSubkey(info, algorithm, usages),
    setup: (password) => requireCore().setup(password),
    unlock: (password) => requireCore().unlock(password),
    unlockWithRecovery: (recoveryKey, newPassword) => requireCore().unlockWithRecovery(recoveryKey, newPassword),
    changeMasterPassword: (current, next, changeOptions) => requireCore().changeMasterPassword(current, next, changeOptions),
    regenerateRecoveryKey: (password) => requireCore().regenerateRecoveryKey(password),
    confirmVaultKey: (password) => requireCore().confirmVaultKey(password),
    async saveDeviceKey() {
      await core?.saveDeviceKey();
    },
    async forgetDeviceKey() {
      await core?.forgetDeviceKey();
    },
    async biometricStatus() {
      return core ? core.biometricStatus() : "unsupported";
    },
    enableBiometric: (password) => requireCore().enableBiometric(password),
    async disableBiometric() {
      await core?.disableBiometric();
    },
    unlockWithBiometric: () => requireCore().unlockWithBiometric(),
    lock(reason = "manual") {
      core?.lock(reason);
    },
  };
}
