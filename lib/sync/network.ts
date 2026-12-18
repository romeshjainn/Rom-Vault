export type NetworkSource = {
  isOnline(): boolean;
  subscribe(listener: (online: boolean) => void): () => void;
  onResume(listener: () => void): () => void;
};

type CapacitorWindow = Window & {
  Capacitor?: { isNativePlatform?: () => boolean; isPluginAvailable?: (name: string) => boolean };
};

type Handle = { remove(): Promise<void> };

function nativePlugin(name: string) {
  if (typeof window === "undefined") return false;
  const { Capacitor } = window as CapacitorWindow;
  return Capacitor?.isNativePlatform?.() === true && Capacitor.isPluginAvailable?.(name) === true;
}

function navigatorOnline() {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}

export function createNetworkSource(): NetworkSource {
  const listeners = new Set<(online: boolean) => void>();
  const resumeListeners = new Set<() => void>();
  let pluginOnline: boolean | null = null;
  let handles: Promise<Handle | null>[] = [];
  let detachWindow: (() => void) | null = null;

  const emit = (online: boolean) => {
    for (const listener of [...listeners]) listener(online);
  };

  const setPluginOnline = (connected: boolean) => {
    const was = pluginOnline ?? navigatorOnline();
    pluginOnline = connected;
    if (connected !== was) emit(connected);
  };

  const attach = () => {
    if (typeof window === "undefined") return;
    const onOnline = () => {
      if (pluginOnline === null) emit(true);
    };
    const onOffline = () => {
      if (pluginOnline === null) emit(false);
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    detachWindow = () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };

    if (nativePlugin("Network")) {
      handles.push(
        import("@capacitor/network")
          .then(async ({ Network }) => {
            const handle = await Network.addListener("networkStatusChange", (status) => setPluginOnline(status.connected));
            const status = await Network.getStatus();
            if (pluginOnline === null) setPluginOnline(status.connected);
            return handle;
          })
          .catch(() => null)
      );
    }
    if (nativePlugin("App")) {
      handles.push(
        import("@capacitor/app")
          .then(({ App }) =>
            App.addListener("resume", () => {
              for (const listener of [...resumeListeners]) listener();
            })
          )
          .catch(() => null)
      );
    }
  };

  const detach = () => {
    detachWindow?.();
    detachWindow = null;
    for (const handle of handles) void handle.then((h) => h?.remove()).catch(() => undefined);
    handles = [];
    pluginOnline = null;
  };

  const track = <T>(set: Set<T>, listener: T) => {
    if (listeners.size + resumeListeners.size === 0) attach();
    set.add(listener);
    return () => {
      if (!set.delete(listener)) return;
      if (listeners.size + resumeListeners.size === 0) detach();
    };
  };

  return {
    isOnline: () => pluginOnline ?? navigatorOnline(),
    subscribe: (listener) => track(listeners, listener),
    onResume: (listener) => track(resumeListeners, listener),
  };
}

let shared: NetworkSource | null = null;

export function networkSource(): NetworkSource {
  shared ??= createNetworkSource();
  return shared;
}
