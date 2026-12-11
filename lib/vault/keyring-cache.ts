import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { getOfflineEnabled } from "@/lib/sync/offline-flag";
import { parseKeyringRecord, type KeyringRecord } from "./keyring";

export const OFFLINE_ENABLED_KEY = "vault:offline-enabled";
export const KEYRING_CACHE_DB = "vault-keyring";
const STORE = "keyring";

export type KeyringCache = {
  get(userId: string): Promise<KeyringRecord | null>;
  put(userId: string, record: KeyringRecord): Promise<void>;
  delete(userId: string): Promise<void>;
};

interface KeyringCacheSchema extends DBSchema {
  keyring: { key: string; value: KeyringRecord };
}

export function isOfflineEnabled(storage?: Pick<Storage, "getItem"> | null): boolean {
  if (storage === undefined && globalStorage()) return getOfflineEnabled();
  try {
    const value = storage?.getItem(OFFLINE_ENABLED_KEY);
    return value === "1" || value === "true";
  } catch {
    return false;
  }
}

function globalStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function createIdbKeyringCache(): KeyringCache | null {
  if (typeof indexedDB === "undefined") return null;
  let dbPromise: Promise<IDBPDatabase<KeyringCacheSchema>> | null = null;

  function db() {
    if (!dbPromise) {
      dbPromise = openDB<KeyringCacheSchema>(KEYRING_CACHE_DB, 1, {
        upgrade(database) {
          if (!database.objectStoreNames.contains(STORE)) database.createObjectStore(STORE);
        },
      });
      dbPromise.catch(() => {
        dbPromise = null;
      });
    }
    return dbPromise;
  }

  return {
    async get(userId) {
      const value = await (await db()).get(STORE, userId);
      if (!value) return null;
      try {
        return parseKeyringRecord(value);
      } catch {
        await (await db()).delete(STORE, userId);
        return null;
      }
    },
    async put(userId, record) {
      await (await db()).put(STORE, parseKeyringRecord(record), userId);
    },
    async delete(userId) {
      await (await db()).delete(STORE, userId);
    },
  };
}

export async function clearCachedKeyring(userId: string): Promise<void> {
  const cache = createIdbKeyringCache();
  if (cache) await cache.delete(userId);
}
