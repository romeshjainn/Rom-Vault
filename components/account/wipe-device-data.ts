import { openUploadStore } from "@/lib/files/upload-store";
import { disableOfflineShell } from "@/lib/pwa/register";
import { clearErrors } from "@/lib/diagnostics/error-log";
import { clearShareInbox } from "@/lib/share-inbox/native";
import { clearSmsState } from "@/lib/sms/state-store";
import { clearPendingTransactions } from "@/lib/transactions/pending-store";
import type { SyncEngine } from "@/lib/sync/engine";
import { localDbName } from "@/lib/sync/local-db";
import { setOfflineEnabled } from "@/lib/sync/offline-flag";
import { clearSavedBiometric } from "@/lib/sync/sign-out-cleanup";
import { cancelAllNotifications } from "@/lib/reminders/native";
import { clearDeviceKey } from "@/lib/vault/device-key-store";
import { clearCachedKeyring } from "@/lib/vault/keyring-cache";
import { forgetOfflineUser } from "@/lib/vault/offline-identity";
import { clearWidgets } from "@/lib/widgets/native";
import { DEVICE_ID_KEY_PREFIX } from "@/components/account/device-registry";

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve();
    try {
      const request = indexedDB.deleteDatabase(name);
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      request.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function wipeDeviceData({
  userId,
  engine,
  clearBiometric = clearSavedBiometric,
}: {
  userId: string;
  engine: SyncEngine | null;
  clearBiometric?: (userId: string) => Promise<void>;
}): Promise<void> {
  await clearDeviceKey(userId).catch(() => undefined);
  await clearBiometric(userId).catch(() => undefined);
  await cancelAllNotifications().catch(() => undefined);
  await clearSmsState(userId).catch(() => undefined);
  await clearPendingTransactions(userId).catch(() => undefined);
  await clearShareInbox().catch(() => undefined);
  await clearWidgets().catch(() => undefined);
  await clearErrors();
  if (engine) {
    await engine.clearLocal({ force: true }).catch(() => undefined);
    await engine.stop().catch(() => undefined);
  }
  try {
    await deleteDatabase(localDbName(userId));
  } catch {}
  await openUploadStore(userId)
    .destroy()
    .catch(() => undefined);
  await clearCachedKeyring(userId).catch(() => undefined);
  setOfflineEnabled(false);
  forgetOfflineUser();
  await disableOfflineShell().catch(() => undefined);
  try {
    localStorage.removeItem(`${DEVICE_ID_KEY_PREFIX}${userId}`);
  } catch {}
}
