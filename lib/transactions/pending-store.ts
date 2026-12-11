import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { pendingTransactionsAad } from "@/lib/crypto/aad";
import { decryptJson, encryptJson, isEnvelope } from "@/lib/crypto/aead";
import type { Envelope } from "@/lib/crypto/types";
import type { Transaction } from "@/lib/types";

const DB_NAME = "vault-pending-transactions";
const STORE = "queue";

type QueueFile = { v: 1; entries: Transaction[] };

interface PendingSchema extends DBSchema {
  queue: { key: string; value: Envelope };
}

export type PendingStorage = {
  read(userId: string): Promise<unknown>;
  write(userId: string, envelope: Envelope): Promise<void>;
  clear(userId: string): Promise<void>;
};

async function withDb<T>(run: (db: IDBPDatabase<PendingSchema>) => Promise<T>): Promise<T> {
  const db = await openDB<PendingSchema>(DB_NAME, 1, {
    upgrade(database) {
      if (!database.objectStoreNames.contains(STORE)) database.createObjectStore(STORE);
    },
  });
  try {
    return await run(db);
  } finally {
    db.close();
  }
}

export const idbPendingStorage: PendingStorage = {
  read: (userId) => withDb((db) => db.get(STORE, userId)),
  write: (userId, envelope) => withDb(async (db) => void (await db.put(STORE, envelope, userId))),
  clear: (userId) => withDb((db) => db.delete(STORE, userId)),
};

export async function clearPendingTransactions(userId: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  await idbPendingStorage.clear(userId);
}

export type PendingQueue = {
  entries(): readonly Transaction[];
  subscribe(listener: () => void): () => void;
  load(): Promise<void>;
  add(entry: Transaction): Promise<void>;
  remove(ids: readonly string[]): Promise<void>;
};

type QueueOptions = { userId: string; vaultKey: CryptoKey; storage?: PendingStorage };

export function createPendingQueue({ userId, vaultKey, storage = idbPendingStorage }: QueueOptions): PendingQueue {
  let entries: readonly Transaction[] = [];
  let writes: Promise<void> = Promise.resolve();
  let loading: Promise<void> | null = null;
  const listeners = new Set<() => void>();

  const emit = () => {
    for (const listener of listeners) listener();
  };

  function persist(): Promise<void> {
    const file: QueueFile = { v: 1, entries: [...entries] };
    const run = writes.then(async () => storage.write(userId, await encryptJson(vaultKey, file, pendingTransactionsAad(userId))));
    writes = run.catch(() => undefined);
    return run;
  }

  async function readSaved(): Promise<Transaction[]> {
    const envelope = await storage.read(userId);
    if (!isEnvelope(envelope)) return [];
    const file = await decryptJson<QueueFile>(vaultKey, envelope, pendingTransactionsAad(userId));
    return file.v === 1 && Array.isArray(file.entries) ? file.entries : [];
  }

  function load(): Promise<void> {
    loading ??= readSaved().then((saved) => {
      if (!saved.length) return;
      const ids = new Set(saved.map((entry) => entry.id));
      entries = [...saved, ...entries.filter((entry) => !ids.has(entry.id))];
      emit();
    });
    return loading;
  }

  return {
    entries: () => entries,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    load,
    async add(entry) {
      await load();
      entries = [...entries, entry];
      emit();
      try {
        await persist();
      } catch (error) {
        entries = entries.filter((item) => item.id !== entry.id);
        emit();
        throw error;
      }
    },
    async remove(ids) {
      if (!ids.length) return;
      await load();
      const drop = new Set(ids);
      entries = entries.filter((entry) => !drop.has(entry.id));
      emit();
      await persist();
    },
  };
}
