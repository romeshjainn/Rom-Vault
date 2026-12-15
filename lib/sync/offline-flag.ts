import { isNativeAndroid } from "@/lib/sms/native";

export const OFFLINE_FLAG_KEY = "vault:offline-enabled";
export const OFFLINE_DEFAULT_KEY = "vault:offline-default-applied";

const CHANGE_EVENT = "vault:offline-enabled-change";

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function getOfflineEnabled(): boolean {
  try {
    const store = storage();
    const value = store?.getItem(OFFLINE_FLAG_KEY);
    if (store && value == null && store.getItem(OFFLINE_DEFAULT_KEY) === null && isNativeAndroid()) {
      store.setItem(OFFLINE_DEFAULT_KEY, "1");
      store.setItem(OFFLINE_FLAG_KEY, "1");
      return true;
    }
    return value === "1" || value === "true";
  } catch {
    return false;
  }
}

export function setOfflineEnabled(enabled: boolean): void {
  try {
    const store = storage();
    if (enabled) store?.setItem(OFFLINE_FLAG_KEY, "1");
    else store?.removeItem(OFFLINE_FLAG_KEY);
  } catch {
    return;
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: enabled }));
  }
}

export function rearmOfflineDefault(): void {
  try {
    storage()?.removeItem(OFFLINE_DEFAULT_KEY);
  } catch {
    return;
  }
}

export function subscribeOfflineEnabled(listener: (enabled: boolean) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onChange = () => listener(getOfflineEnabled());
  const onStorage = (event: StorageEvent) => {
    if (event.key === OFFLINE_FLAG_KEY || event.key === null) onChange();
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}
