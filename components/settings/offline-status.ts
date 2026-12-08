import { formatRelative } from "@/lib/format";
import { isSessionEndedCode, syncErrorMessage } from "@/lib/sync/errors";
import type { OfflineCopy } from "@/lib/sync/offline-copy";
import type { SyncStatus } from "@/lib/sync/types";

export type Readiness = { label: string; tone: "muted" | "progress" | "ready" | "error"; description: string };

export function offlineReadiness(enabled: boolean, status: SyncStatus | null, online: boolean, copy: OfflineCopy): Readiness {
  if (!enabled) return { label: "Off", tone: "muted", description: "Vault needs a connection on this device." };
  if (status?.offlineReady && !copy.appSaved) {
    return online
      ? { label: "Preparing", tone: "progress", description: "Saving the app on this device. Keep Vault open." }
      : { label: "Not ready", tone: "error", description: "Connect so Vault can finish saving the app on this device." };
  }
  if (status?.offlineReady && online && copy.filesFailed) {
    return { label: "Files missing", tone: "error", description: "Vault opens without a connection, but some files aren't saved. Download them below." };
  }
  if (status?.offlineReady && online && !copy.filesSaved) {
    return { label: "Preparing", tone: "progress", description: "Saving your files on this device. Keep Vault open." };
  }
  if (status?.offlineReady) {
    return { label: "Ready", tone: "ready", description: "Your encrypted vault is saved on this device and opens without a connection." };
  }
  if (!online) return { label: "Not ready", tone: "error", description: "Connect once so Vault can save your encrypted vault on this device." };
  if (status?.state === "error") {
    const code = status.errorCode;
    const description =
      code === "local_quota" || isSessionEndedCode(code)
        ? syncErrorMessage(code!)
        : "Saving your vault on this device failed. Try syncing again.";
    return { label: "Not ready", tone: "error", description };
  }
  return { label: "Preparing", tone: "progress", description: "Downloading your encrypted vault to this device." };
}

export const OFFLINE_TONES: Record<Readiness["tone"], string> = {
  muted: "text-muted-foreground",
  progress: "border-warning/25 bg-warning/10 text-warning",
  ready: "border-success/25 bg-success/10 text-success",
  error: "border-destructive/25 bg-destructive/10 text-destructive",
};

export function syncSummary(status: SyncStatus | null, online: boolean) {
  if (!status) return "Sync starts after your vault is unlocked.";
  const last = status.lastSyncAt ? `Last synced ${formatRelative(status.lastSyncAt)}` : "Not synced yet";
  if (!online || status.state === "offline") return `Offline. Changes are saved here and sync when you reconnect. ${last}.`;
  if (status.state === "syncing") return "Syncing…";
  if (status.state === "error") return `${status.errorCode ? syncErrorMessage(status.errorCode) : "Last sync failed."} ${last}.`;
  return last;
}
