import { disableOfflineShell } from "@/lib/pwa/register";
import { createSyncEngine, type SyncEngine, type SyncSupabaseClient } from "@/lib/sync/engine";
import { openLocalDb } from "@/lib/sync/local-db";
import { getOfflineEnabled, rearmOfflineDefault, setOfflineEnabled } from "@/lib/sync/offline-flag";
import { clearErrors } from "@/lib/diagnostics/error-log";
import { clearShareInbox } from "@/lib/share-inbox/native";
import { clearSmsState } from "@/lib/sms/state-store";
import { createLogger } from "@/lib/security/logger";
import { cancelAllNotifications } from "@/lib/reminders/native";
import { createNativeBiometricStore } from "@/lib/vault/biometric-store";
import { clearDeviceKey } from "@/lib/vault/device-key-store";
import { clearCachedKeyring } from "@/lib/vault/keyring-cache";
import { forgetOfflineUser } from "@/lib/vault/offline-identity";
import { createPasskeyBiometricStore } from "@/lib/vault/passkey-store";
import { clearWidgets } from "@/lib/widgets/native";

export const SIGN_OUT_FLUSH_TIMEOUT_MS = 5_000;

export type SignOutCleanupOptions = {
  userId: string;
  supabase: SyncSupabaseClient;
  engine?: Pick<SyncEngine, "stop"> | null;
  flushTimeoutMs?: number;
  isOnline?: () => boolean;
  clearKeyring?: (userId: string) => Promise<void>;
  disableShell?: () => Promise<unknown>;
  clearBiometric?: (userId: string) => Promise<void>;
};

export type SignOutCleanupResult = { removed: boolean; keptPendingChanges: number };

const log = createLogger("sync");

export async function clearSavedBiometric(userId: string): Promise<void> {
  await (createNativeBiometricStore() ?? createPasskeyBiometricStore())?.clear(userId);
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

export async function clearLocalDataOnSignOut(options: SignOutCleanupOptions): Promise<SignOutCleanupResult> {
  const { userId, supabase } = options;
  const clearKeyring = options.clearKeyring ?? clearCachedKeyring;
  const disableShell = options.disableShell ?? disableOfflineShell;
  const clearBiometric = options.clearBiometric ?? clearSavedBiometric;
  let result: SignOutCleanupResult = { removed: false, keptPendingChanges: 0 };

  await clearDeviceKey(userId).catch(() => undefined);
  await cancelAllNotifications().catch(() => undefined);
  await clearSmsState(userId).catch(() => undefined);
  await clearShareInbox().catch(() => undefined);
  await clearWidgets().catch(() => undefined);
  await clearErrors();
  await clearBiometric(userId).catch(() => undefined);
  if (options.engine) await options.engine.stop().catch(() => undefined);

  const flusher = createSyncEngine({
    userId,
    supabase,
    offlineEnabled: false,
    realtime: false,
    persistOfflineFlag: false,
    ...(options.isOnline ? { isOnline: options.isOnline } : {}),
  });
  const cleared = await withTimeout(flusher.clearLocal(), options.flushTimeoutMs ?? SIGN_OUT_FLUSH_TIMEOUT_MS);
  if (cleared?.cleared) {
    result = { removed: true, keptPendingChanges: 0 };
  } else {
    const localDb = openLocalDb(userId);
    try {
      await localDb.clearMirror();
      const counts = await localDb.countOutbox();
      result = { removed: false, keptPendingChanges: counts.pending + counts.failed };
    } catch {
      log.warn("Could not clear the offline copy on sign-out");
    } finally {
      localDb.close();
    }
  }
  void flusher.stop().catch(() => undefined);

  const wasOffline = getOfflineEnabled();
  setOfflineEnabled(false);
  forgetOfflineUser();
  await clearKeyring(userId).catch(() => undefined);
  await disableShell().catch(() => undefined);
  if (wasOffline) rearmOfflineDefault();
  return result;
}
