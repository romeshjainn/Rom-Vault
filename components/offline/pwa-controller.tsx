"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { runningBuild } from "@/lib/ota/build-info";
import { OTA_SHELL_URLS } from "@/lib/ota/shell-urls";
import {
  applyUpdate,
  clearPwaCaches,
  clearShellCaches,
  isServiceWorkerSupported,
  registerServiceWorker,
  unregisterServiceWorkers,
  warmAppShell,
  watchForUpdates,
} from "@/lib/pwa/register";
import { isNativeAndroid } from "@/lib/sms/native";
import { getOfflineEnabled, subscribeOfflineEnabled } from "@/lib/sync/offline-flag";

const UPDATE_TOAST_ID = "vault-app-update";
export const WARMED_KEY = "vault:pwa-warmed";
const DEFAULT_WARM_URLS = OTA_SHELL_URLS;

type PwaControllerProps = {
  warmUrls?: readonly string[];
  warm?: boolean;
  enabledInDevelopment?: boolean;
};

function markWarmed(): boolean {
  if (navigator.onLine === false) return false;
  const build = runningBuild?.id ?? "dev";
  try {
    if (window.localStorage.getItem(WARMED_KEY) === build) return false;
    window.localStorage.setItem(WARMED_KEY, build);
  } catch {
    return true;
  }
  return true;
}

function forgetWarmed() {
  try {
    window.localStorage.removeItem(WARMED_KEY);
  } catch {}
}

function showUpdateToast(worker: ServiceWorker) {
  if (isNativeAndroid()) return;
  toast("Update available", {
    id: UPDATE_TOAST_ID,
    description: "Reload to use the latest version. You'll unlock your vault again.",
    duration: Number.POSITIVE_INFINITY,
    action: { label: "Reload", onClick: () => applyUpdate(worker) },
  });
}

export function PwaController({ warmUrls = DEFAULT_WARM_URLS, warm = true, enabledInDevelopment = false }: PwaControllerProps) {
  useEffect(() => {
    if (!isServiceWorkerSupported()) return;
    const localHost = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
    const allowed = enabledInDevelopment || (process.env.NODE_ENV === "production" && !localHost);
    let disposed = false;
    let stopWatching: (() => void) | null = null;
    let queue: Promise<void> = Promise.resolve();

    const apply = (enabled: boolean) => {
      queue = queue.then(async () => {
        if (disposed) return;
        stopWatching?.();
        stopWatching = null;
        if (!allowed) {
          await unregisterServiceWorkers();
          await clearPwaCaches();
          return;
        }
        if (!enabled) {
          forgetWarmed();
          await clearShellCaches();
        }
        const registration = await registerServiceWorker();
        if (!registration || disposed) return;
        stopWatching = watchForUpdates(registration, showUpdateToast);
        await navigator.serviceWorker.ready;
        if (!disposed && enabled && warm && markWarmed()) warmAppShell(registration, warmUrls);
      });
    };

    apply(getOfflineEnabled());
    const unsubscribe = subscribeOfflineEnabled(apply);
    return () => {
      disposed = true;
      unsubscribe();
      stopWatching?.();
    };
  }, [warmUrls, warm, enabledInDevelopment]);

  return null;
}
