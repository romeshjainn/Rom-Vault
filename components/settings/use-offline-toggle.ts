"use client";

import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { OTA_SHELL_URLS } from "@/lib/ota/shell-urls";
import { disableOfflineShell, registerServiceWorker, warmAppShell } from "@/lib/pwa/register";
import { useOnlineStatus } from "@/lib/pwa/use-online-status";
import { createClient } from "@/lib/supabase/client";
import { getOfflineEnabled, setOfflineEnabled, subscribeOfflineEnabled } from "@/lib/sync/offline-flag";
import { recordSecurityEvent } from "@/lib/sync/security-events";
import { clearCachedKeyring } from "@/lib/vault/keyring-cache";
import { useVaultSession } from "@/lib/vault/session-provider";
import { deviceIdFor, setDeviceOfflineFlag } from "@/components/account/device-registry";
import { useSyncEngine } from "@/components/settings/use-sync-engine";

export type OfflineToggle = {
  enabled: boolean;
  busy: boolean;
  canToggle: boolean;
  reason: string | null;
  toggle: (next: boolean) => Promise<void>;
};

export type UseOfflineToggleOptions = {
  onSettled?: () => void;
};

export function useOfflineToggle({ onSettled }: UseOfflineToggleOptions = {}): OfflineToggle {
  const session = useVaultSession();
  const engine = useSyncEngine();
  const online = useOnlineStatus();
  const enabled = useSyncExternalStore(subscribeOfflineEnabled, getOfflineEnabled, () => false);
  const [busy, setBusy] = useState(false);
  const userId = session.userId;

  async function updateDeviceFlag(value: boolean) {
    if (!userId) return;
    await setDeviceOfflineFlag(createClient(), deviceIdFor(userId), value).catch(() => undefined);
  }

  async function toggle(next: boolean) {
    setBusy(true);
    try {
      if (next) {
        if (engine) await engine.setOfflineEnabled(true);
        else setOfflineEnabled(true);
        const registration = await registerServiceWorker();
        if (registration) {
          const ready = await navigator.serviceWorker.ready.catch(() => registration);
          warmAppShell(ready, OTA_SHELL_URLS);
        }
        toast.success("Offline access on", {
          description: registration ? "Vault is saving an encrypted copy on this device." : "Your data is saved here, but this browser can't open Vault offline.",
        });
      } else {
        if (engine) await engine.setOfflineEnabled(false);
        else setOfflineEnabled(false);
        if (userId) await clearCachedKeyring(userId).catch(() => undefined);
        await disableOfflineShell();
        toast.success("Offline access off", { description: "Offline keys and downloaded files were removed. An encrypted cache stays on this device until you sign out." });
      }
      await updateDeviceFlag(next);
      if (online) void recordSecurityEvent(createClient(), next ? "offline_enabled" : "offline_disabled");
    } catch {
      toast.error("Couldn't change offline access", { description: "Try again in a moment." });
    } finally {
      setBusy(false);
      onSettled?.();
    }
  }

  const offlineBlocked = !online && !enabled;
  const canToggle = !busy && !offlineBlocked;
  const reason = busy ? "Changing offline access…" : offlineBlocked ? "Connect to the internet to turn on offline access." : null;

  return { enabled, busy, canToggle, reason, toggle };
}
