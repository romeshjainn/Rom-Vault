// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { randomUUID } from "node:crypto";
import { openDB } from "idb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { wipeDeviceData } from "@/components/account/wipe-device-data";
import { DEVICE_ID_KEY_PREFIX } from "@/components/account/device-registry";
import { listErrors, recordError } from "@/lib/diagnostics/error-log";
import { openUploadStore } from "@/lib/files/upload-store";
import { createSyncEngine } from "@/lib/sync/engine";
import { localDbName, openLocalDb } from "@/lib/sync/local-db";
import { OFFLINE_FLAG_KEY } from "@/lib/sync/offline-flag";
import { clearLocalDataOnSignOut } from "@/lib/sync/sign-out-cleanup";
import { DEVICE_KEY_DB, DEVICE_KEY_MARKER_PREFIX } from "@/lib/vault/device-key-store";
import { KEYRING_CACHE_DB } from "@/lib/vault/keyring-cache";
import { FakeRemote, makeEnvelope } from "./fake-remote";

const OFFLINE_USER_KEY = "vault:offline-user";

class FakeCaches {
  names = new Set<string>();
  async keys() {
    return [...this.names];
  }
  async delete(name: string) {
    return this.names.delete(name);
  }
}

async function dbNames(): Promise<string[]> {
  return (await indexedDB.databases()).map((db) => db.name ?? "");
}

async function seedDevice(userId: string) {
  localStorage.setItem(OFFLINE_FLAG_KEY, "1");
  localStorage.setItem(OFFLINE_USER_KEY, userId);
  localStorage.setItem(`${DEVICE_KEY_MARKER_PREFIX}${userId}`, "marker");
  const keyring = await openDB(KEYRING_CACHE_DB, 1, { upgrade: (db) => void db.createObjectStore("keyring") });
  await keyring.put("keyring", { saved: true }, userId);
  keyring.close();
  const deviceKeys = await openDB(DEVICE_KEY_DB, 1, { upgrade: (db) => void db.createObjectStore("keys") });
  await deviceKeys.put("keys", { id: "marker" }, userId);
  deviceKeys.close();
  const uploads = openUploadStore(userId);
  await uploads.ids();
  uploads.close();
  const local = openLocalDb(userId);
  await local.readMirror();
  local.close();
  const caches = new FakeCaches();
  for (const name of ["vault-shell-v9", "vault-shell-rsc-v9", "vault-static-v9", "other-app"]) caches.names.add(name);
  vi.stubGlobal("caches", caches);
  return caches;
}

async function savedRecord(dbName: string, store: string, key: string) {
  const db = await openDB(dbName, 1);
  try {
    return await db.get(store, key);
  } finally {
    db.close();
  }
}

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("sign-out cleanup on this device", () => {
  it("removes the offline copy, saved keys, biometric unlock, flags and cached app shell", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    const caches = await seedDevice(userId);
    const clearBiometric = vi.fn(async () => undefined);

    await recordError("sync", new Error("boom"));
    const result = await clearLocalDataOnSignOut({ userId, supabase: remote.client(), clearBiometric });
    expect(await listErrors()).toEqual([]);

    expect(result).toEqual({ removed: true, keptPendingChanges: 0 });
    const names = await dbNames();
    expect(names).not.toContain(localDbName(userId));
    expect(names).not.toContain(`vault-uploads-${userId}`);
    expect(await savedRecord(KEYRING_CACHE_DB, "keyring", userId)).toBeUndefined();
    expect(await savedRecord(DEVICE_KEY_DB, "keys", userId)).toBeUndefined();
    expect(clearBiometric).toHaveBeenCalledWith(userId);
    expect(localStorage.getItem(OFFLINE_FLAG_KEY)).toBeNull();
    expect(localStorage.getItem(OFFLINE_USER_KEY)).toBeNull();
    expect(localStorage.getItem(`${DEVICE_KEY_MARKER_PREFIX}${userId}`)).toBeNull();
    expect([...caches.names]).toEqual(["other-app"]);
  });

  it("still clears keys and flags when unsynced changes are kept", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    await seedDevice(userId);
    const offline = createSyncEngine({ userId, supabase: remote.client(), offlineEnabled: false, persistOfflineFlag: false, realtime: false, isOnline: () => false });
    await offline.enqueue({ id: "o-1", collection: "notes", envelope: makeEnvelope() });
    await offline.stop();
    const clearBiometric = vi.fn(async () => undefined);

    const result = await clearLocalDataOnSignOut({ userId, supabase: remote.client(), isOnline: () => false, clearBiometric });

    expect(result).toEqual({ removed: false, keptPendingChanges: 1 });

    expect(await savedRecord(KEYRING_CACHE_DB, "keyring", userId)).toBeUndefined();
    expect(clearBiometric).toHaveBeenCalledWith(userId);
    expect(localStorage.getItem(OFFLINE_FLAG_KEY)).toBeNull();
    expect(localStorage.getItem(OFFLINE_USER_KEY)).toBeNull();
  });
});

describe("account deletion wipe", () => {
  it("removes every local store for the user even without a running engine", async () => {
    const userId = randomUUID();
    const caches = await seedDevice(userId);
    localStorage.setItem(`${DEVICE_ID_KEY_PREFIX}${userId}`, randomUUID());
    const clearBiometric = vi.fn(async () => undefined);

    await recordError("sync", new Error("boom"));
    expect(await listErrors()).toHaveLength(1);

    await wipeDeviceData({ userId, engine: null, clearBiometric });
    expect(await listErrors()).toEqual([]);

    const names = await dbNames();
    expect(names).not.toContain(localDbName(userId));
    expect(names).not.toContain(`vault-uploads-${userId}`);
    expect(await savedRecord(KEYRING_CACHE_DB, "keyring", userId)).toBeUndefined();
    expect(await savedRecord(DEVICE_KEY_DB, "keys", userId)).toBeUndefined();
    expect(clearBiometric).toHaveBeenCalledWith(userId);
    expect(localStorage.getItem(OFFLINE_FLAG_KEY)).toBeNull();
    expect(localStorage.getItem(OFFLINE_USER_KEY)).toBeNull();
    expect(localStorage.getItem(`${DEVICE_KEY_MARKER_PREFIX}${userId}`)).toBeNull();
    expect(localStorage.getItem(`${DEVICE_ID_KEY_PREFIX}${userId}`)).toBeNull();
    expect([...caches.names]).toEqual(["other-app"]);
  });
});
