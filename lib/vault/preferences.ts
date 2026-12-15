export const AUTO_LOCK_MINUTES_KEY = "vault:auto-lock-minutes";
export const LOCK_ON_HIDE_KEY = "vault:lock-on-hide";
export const HIDE_GRACE_SECONDS_KEY = "vault:lock-on-hide-grace-seconds";
export const STAY_UNLOCKED_KEY = "vault:stay-unlocked";
export const BIOMETRIC_HINT_KEY = "vault:biometric";

export const AUTO_LOCK_MINUTE_OPTIONS = [1, 5, 15, 30, 60, 0] as const;
export const HIDE_GRACE_SECOND_OPTIONS = [0, 15, 30, 60, 300] as const;
export const DEFAULT_AUTO_LOCK_MINUTES = 5;
export const DEFAULT_HIDE_GRACE_SECONDS = 30;

export type LockPreferences = {
  autoLockMinutes: number;
  lockOnHide: boolean;
  hideGraceSeconds: number;
};

export const DEFAULT_LOCK_PREFERENCES: LockPreferences = {
  autoLockMinutes: DEFAULT_AUTO_LOCK_MINUTES,
  lockOnHide: false,
  hideGraceSeconds: DEFAULT_HIDE_GRACE_SECONDS,
};

type PrefStorage = Pick<Storage, "getItem" | "setItem">;

function storage(): PrefStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function readOption(store: PrefStorage | null, key: string, options: readonly number[], fallback: number) {
  try {
    const raw = store?.getItem(key);
    if (raw === null || raw === undefined || raw.trim() === "") return fallback;
    const value = Number(raw);
    return options.includes(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

export function readLockPreferences(store: PrefStorage | null = storage()): LockPreferences {
  let lockOnHide = false;
  try {
    lockOnHide = store?.getItem(LOCK_ON_HIDE_KEY) === "1";
  } catch {}
  return {
    autoLockMinutes: readOption(store, AUTO_LOCK_MINUTES_KEY, AUTO_LOCK_MINUTE_OPTIONS, DEFAULT_AUTO_LOCK_MINUTES),
    lockOnHide,
    hideGraceSeconds: readOption(store, HIDE_GRACE_SECONDS_KEY, HIDE_GRACE_SECOND_OPTIONS, DEFAULT_HIDE_GRACE_SECONDS),
  };
}

export function isStayUnlocked(store: PrefStorage | null = storage()): boolean {
  try {
    if (!store || store.getItem(STAY_UNLOCKED_KEY) === "0") return false;
  } catch {
    return false;
  }
  const prefs = readLockPreferences(store);
  return prefs.autoLockMinutes === 0 && !prefs.lockOnHide;
}

const listeners = new Set<() => void>();
let snapshot: LockPreferences | null = null;

function emit() {
  snapshot = null;
  for (const listener of [...listeners]) listener();
}

export function getLockPreferencesSnapshot(): LockPreferences {
  const next = readLockPreferences();
  if (
    !snapshot ||
    snapshot.autoLockMinutes !== next.autoLockMinutes ||
    snapshot.lockOnHide !== next.lockOnHide ||
    snapshot.hideGraceSeconds !== next.hideGraceSeconds
  ) {
    snapshot = next;
  }
  return snapshot;
}

export function getServerLockPreferences(): LockPreferences {
  return DEFAULT_LOCK_PREFERENCES;
}

export function subscribeLockPreferences(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || [AUTO_LOCK_MINUTES_KEY, LOCK_ON_HIDE_KEY, HIDE_GRACE_SECONDS_KEY, STAY_UNLOCKED_KEY].includes(event.key)) emit();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

function write(key: string, value: string, store: PrefStorage | null = storage()) {
  try {
    store?.setItem(key, value);
  } catch {}
  emit();
}

export function setAutoLockMinutes(minutes: number) {
  if (!AUTO_LOCK_MINUTE_OPTIONS.includes(minutes as (typeof AUTO_LOCK_MINUTE_OPTIONS)[number])) {
    throw new RangeError("Unsupported auto-lock duration");
  }
  if (minutes === 0 && readLockPreferences().autoLockMinutes !== 0) setStayUnlocked(false);
  write(AUTO_LOCK_MINUTES_KEY, String(minutes));
}

export function setLockOnHide(enabled: boolean) {
  write(LOCK_ON_HIDE_KEY, enabled ? "1" : "0");
}

export function readBiometricHint(store: PrefStorage | null = storage()): boolean {
  try {
    return store?.getItem(BIOMETRIC_HINT_KEY) === "1";
  } catch {
    return false;
  }
}

export function setBiometricHint(enabled: boolean) {
  try {
    storage()?.setItem(BIOMETRIC_HINT_KEY, enabled ? "1" : "0");
  } catch {}
}

export function setStayUnlocked(enabled: boolean) {
  if (enabled) {
    write(AUTO_LOCK_MINUTES_KEY, "0");
    write(LOCK_ON_HIDE_KEY, "0");
  } else if (isStayUnlocked()) {
    write(AUTO_LOCK_MINUTES_KEY, String(DEFAULT_AUTO_LOCK_MINUTES));
  }
  write(STAY_UNLOCKED_KEY, enabled ? "1" : "0");
}

export function setHideGraceSeconds(seconds: number) {
  if (!HIDE_GRACE_SECOND_OPTIONS.includes(seconds as (typeof HIDE_GRACE_SECOND_OPTIONS)[number])) {
    throw new RangeError("Unsupported lock grace period");
  }
  write(HIDE_GRACE_SECONDS_KEY, String(seconds));
}
