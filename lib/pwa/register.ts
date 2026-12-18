import { CACHE_PREFIX, SHELL_CACHE_PREFIX } from "@/lib/pwa/sw-rules";

export const SW_URL = "/sw.js";
export const SW_SCOPE = "/";

export type SwMessage =
  | { type: "SKIP_WAITING" }
  | { type: "WARM_URLS"; urls: string[] }
  | { type: "CLEAR_CACHES" }
  | { type: "GET_VERSION" };

export function isServiceWorkerSupported(): boolean {
  return typeof window !== "undefined" && typeof navigator !== "undefined" && "serviceWorker" in navigator && window.isSecureContext !== false;
}

function isVaultWorker(worker: ServiceWorker | null | undefined): boolean {
  if (!worker) return false;
  try {
    return new URL(worker.scriptURL).pathname === SW_URL;
  } catch {
    return false;
  }
}

export function isVaultRegistration(registration: ServiceWorkerRegistration): boolean {
  return isVaultWorker(registration.active) || isVaultWorker(registration.waiting) || isVaultWorker(registration.installing);
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!isServiceWorkerSupported()) return null;
  try {
    return await navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE, type: "classic", updateViaCache: "none" });
  } catch {
    return null;
  }
}

export function watchForUpdates(registration: ServiceWorkerRegistration, onUpdate: (worker: ServiceWorker) => void): () => void {
  const container = navigator.serviceWorker;
  const cleanups: Array<() => void> = [];
  let notified: ServiceWorker | null = null;

  const notify = (worker: ServiceWorker | null) => {
    if (!worker || worker === notified || !container.controller) return;
    notified = worker;
    onUpdate(worker);
  };

  const track = (worker: ServiceWorker | null) => {
    if (!worker) return;
    const onState = () => {
      if (worker.state === "installed") notify(worker);
    };
    worker.addEventListener("statechange", onState);
    cleanups.push(() => worker.removeEventListener("statechange", onState));
  };

  notify(registration.waiting);
  track(registration.installing);
  const onUpdateFound = () => track(registration.installing);
  registration.addEventListener("updatefound", onUpdateFound);
  cleanups.push(() => registration.removeEventListener("updatefound", onUpdateFound));

  return () => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  };
}

export function applyUpdate(worker: ServiceWorker, reload: () => void = () => window.location.reload()): void {
  const container = navigator.serviceWorker;
  let reloaded = false;
  const onControllerChange = () => {
    if (reloaded) return;
    reloaded = true;
    container.removeEventListener("controllerchange", onControllerChange);
    reload();
  };
  container.addEventListener("controllerchange", onControllerChange);
  worker.postMessage({ type: "SKIP_WAITING" } satisfies SwMessage);
}

export function warmAppShell(registration: ServiceWorkerRegistration, urls: readonly string[]): boolean {
  const worker = registration.active;
  if (!worker || urls.length === 0) return false;
  worker.postMessage({ type: "WARM_URLS", urls: [...urls] } satisfies SwMessage);
  return true;
}

export type WarmResult = { saved: number; failed: number };
export const WARM_TIMEOUT_MS = 60_000;

function isWarmReply(data: unknown): data is WarmResult & { type: "WARMED" } {
  if (!data || typeof data !== "object") return false;
  const reply = data as Record<string, unknown>;
  return reply.type === "WARMED" && typeof reply.saved === "number" && typeof reply.failed === "number";
}

export function warmAppShellAndWait(
  registration: ServiceWorkerRegistration,
  urls: readonly string[],
  timeoutMs = WARM_TIMEOUT_MS,
): Promise<WarmResult | null> {
  const worker = registration.active;
  if (!worker || urls.length === 0) return Promise.resolve(null);
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const finish = (result: WarmResult | null) => {
      clearTimeout(timer);
      channel.port1.onmessage = null;
      channel.port1.close();
      resolve(result);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    channel.port1.onmessage = (event: MessageEvent) => {
      if (isWarmReply(event.data)) finish({ saved: event.data.saved, failed: event.data.failed });
    };
    try {
      worker.postMessage({ type: "WARM_URLS", urls: [...urls] } satisfies SwMessage, [channel.port2]);
    } catch {
      finish(null);
    }
  });
}

export async function unregisterServiceWorkers(): Promise<number> {
  if (!isServiceWorkerSupported()) return 0;
  let registrations: readonly ServiceWorkerRegistration[];
  try {
    registrations = await navigator.serviceWorker.getRegistrations();
  } catch {
    return 0;
  }
  const results = await Promise.all(
    registrations.filter(isVaultRegistration).map((registration) => registration.unregister().catch(() => false)),
  );
  return results.filter(Boolean).length;
}

async function deleteCaches(prefix: string): Promise<number> {
  if (typeof caches === "undefined") return 0;
  try {
    const names = await caches.keys();
    const results = await Promise.all(names.filter((name) => name.startsWith(prefix)).map((name) => caches.delete(name)));
    return results.filter(Boolean).length;
  } catch {
    return 0;
  }
}

export function clearPwaCaches(): Promise<number> {
  return deleteCaches(CACHE_PREFIX);
}

export function clearShellCaches(): Promise<number> {
  return deleteCaches(SHELL_CACHE_PREFIX);
}

export async function disableOfflineShell(): Promise<{ cleared: number }> {
  return { cleared: await clearPwaCaches() };
}
