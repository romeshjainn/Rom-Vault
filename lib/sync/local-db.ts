import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from "idb";
import { isQuotaError, SyncError, type SyncErrorCode } from "@/lib/sync/errors";
import {
  attachmentRecordSchema,
  cachedKeyringSchema,
  outboxEntrySchema,
  remoteRowSchema,
  syncMetaSchema,
  VAULT_COLLECTIONS,
} from "@/lib/sync/schema";
import type {
  AttachmentCacheRecord,
  CachedKeyring,
  LocalChange,
  OutboxEntry,
  RemoteRow,
} from "@/lib/sync/types";

export const LOCAL_DB_VERSION = 1;

interface VaultLocalSchema extends DBSchema {
  items: { key: string; value: unknown };
  staging: { key: string; value: unknown };
  outbox: { key: string; value: unknown };
  attachments: { key: string; value: unknown };
  meta: { key: string; value: unknown };
}

type Db = IDBPDatabase<VaultLocalSchema>;

export type MirrorTarget = "items" | "staging";

export type SyncMeta = {
  cursor: number;
  ready: boolean;
  stagingCursor: number;
  repairIds: string[];
  lastSyncAt: string | null;
};

export type SyncMetaRead = SyncMeta & { corrupt: boolean; covered: boolean };

export type OutboxCompletion = "removed" | "rebased" | "missing";

export type QueuedChange = {
  change: Required<Pick<LocalChange, "clientUpdatedAt">> & LocalChange;
  baseRevision: number;
  order: number;
};

export type LocalDb = {
  readonly name: string;
  readMirror(): Promise<{ rows: RemoteRow[]; corruptIds: string[] }>;
  readSyncMeta(): Promise<SyncMetaRead>;
  writePage(target: MirrorTarget, rows: RemoteRow[], cursor: number): Promise<void>;
  putMirrorRows(rows: RemoteRow[]): Promise<void>;
  deleteMirrorRows(ids: string[]): Promise<void>;
  commitStaging(): Promise<number>;
  markMirrorCovered(cursor: number): Promise<void>;
  resetMirror(): Promise<void>;
  setRepairIds(ids: string[]): Promise<void>;
  setLastSyncAt(value: string): Promise<void>;
  readOutbox(): Promise<{ entries: OutboxEntry[]; corruptIds: string[] }>;
  outboxIds(): Promise<Set<string>>;
  enqueueAll(queued: readonly QueuedChange[]): Promise<OutboxEntry[]>;
  completeOutbox(id: string, version: number, revision: number): Promise<OutboxCompletion>;
  rebaseOutbox(id: string, revision: number): Promise<void>;
  discardOutbox(id: string, version: number): Promise<boolean>;
  markOutboxFailed(id: string, version: number, code: SyncErrorCode): Promise<void>;
  discardFailedOutbox(): Promise<OutboxEntry[]>;
  replaceOutbox(
    id: string,
    version: number,
    next: Pick<OutboxEntry, "envelope" | "deleted" | "clientUpdatedAt" | "baseRevision"> & { touch?: boolean },
  ): Promise<boolean>;
  resetFailedOutbox(): Promise<number>;
  countOutbox(): Promise<{ pending: number; failed: number; failedCode?: SyncErrorCode }>;
  putAttachment(record: AttachmentCacheRecord): Promise<void>;
  getAttachment(id: string): Promise<AttachmentCacheRecord | null>;
  deleteAttachment(id: string): Promise<void>;
  attachmentIds(): Promise<Set<string>>;
  trimAttachments(maxBytes: number): Promise<void>;
  getQuery(key: string): Promise<unknown>;
  putQuery(key: string, value: unknown): Promise<void>;
  clearQueries(prefix: string): Promise<void>;
  getSecurityEpoch(): Promise<number | null>;
  setSecurityEpoch(epoch: number): Promise<void>;
  getKeyring(): Promise<CachedKeyring | null>;
  putKeyring(keyring: CachedKeyring): Promise<void>;
  deleteKeyring(): Promise<void>;
  clearMirror(): Promise<void>;
  clearOfflineExtras(): Promise<void>;
  getPendingAttachmentDeletes(): Promise<string[]>;
  setPendingAttachmentDeletes(ids: string[]): Promise<void>;
  close(): void;
  destroy(): Promise<void>;
};

const USER_ID = /^[A-Za-z0-9-]{1,128}$/;
const QUERY_PREFIX = "query:";
const PENDING_DELETES_KEY = "pendingAttachmentDeletes";
const PENDING_DELETE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Kept inside "items" on purpose. Builds that don't know it treat it as a corrupt row and delete it, so if it is
// missing, or its cursor is behind, another build has touched the mirror and may have skipped collections.
const COVERAGE_ID = "~collections";
const COVERED_COLLECTIONS = [...VAULT_COLLECTIONS].sort().join(",");

type Coverage = { id: typeof COVERAGE_ID; collections: string; cursor: number };

function coverageAt(cursor: number): Coverage {
  return { id: COVERAGE_ID, collections: COVERED_COLLECTIONS, cursor };
}

function readCoverage(value: unknown): number | null {
  const coverage = value as Partial<Coverage> | undefined;
  return coverage?.collections === COVERED_COLLECTIONS && typeof coverage.cursor === "number" ? coverage.cursor : null;
}

export function localDbName(userId: string): string {
  if (!USER_ID.test(userId)) throw new SyncError("local_storage");
  return `vault-${userId}`;
}

function parseRow(value: unknown): RemoteRow | null {
  const parsed = remoteRowSchema.safeParse(value);
  return parsed.success ? (parsed.data as RemoteRow) : null;
}

function parseEntry(value: unknown): OutboxEntry | null {
  const parsed = outboxEntrySchema.safeParse(value);
  return parsed.success ? (parsed.data as OutboxEntry) : null;
}

function isFromNewerBuild(value: unknown): boolean {
  const collection = (value as { collection?: unknown } | null | undefined)?.collection;
  if (typeof collection !== "string" || (VAULT_COLLECTIONS as readonly string[]).includes(collection)) return false;
  return parseEntry({ ...(value as object), collection: VAULT_COLLECTIONS[0] }) !== null;
}

function stripPending(row: RemoteRow): RemoteRow {
  const { pending, ...rest } = row;
  void pending;
  return rest;
}

const DEFAULT_META: SyncMeta = { cursor: 0, ready: false, stagingCursor: 0, repairIds: [], lastSyncAt: null };

async function wrapStorage<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof SyncError) throw error;
    const cause = error instanceof Error && "cause" in error ? (error as { cause?: unknown }).cause : undefined;
    if (isQuotaError(error) || isQuotaError(cause)) throw new SyncError("local_quota");
    throw new SyncError("local_storage");
  }
}

export function openLocalDb(userId: string): LocalDb {
  const name = localDbName(userId);
  let handle: Promise<Db> | null = null;

  function db(): Promise<Db> {
    if (!handle) {
      const opening = openDB<VaultLocalSchema>(name, LOCAL_DB_VERSION, {
        upgrade(database) {
          if (!database.objectStoreNames.contains("items")) database.createObjectStore("items", { keyPath: "id" });
          if (!database.objectStoreNames.contains("staging")) database.createObjectStore("staging", { keyPath: "id" });
          if (!database.objectStoreNames.contains("outbox")) database.createObjectStore("outbox", { keyPath: "id" });
          if (!database.objectStoreNames.contains("attachments")) {
            database.createObjectStore("attachments", { keyPath: "id" });
          }
          if (!database.objectStoreNames.contains("meta")) database.createObjectStore("meta");
        },
        blocking() {
          void opening.then((database) => database.close());
          handle = null;
        },
        terminated() {
          handle = null;
        },
      });
      handle = opening;
      opening.catch(() => {
        if (handle === opening) handle = null;
      });
    }
    return handle;
  }

  async function readOutboxRaw(database: Db): Promise<{ entries: OutboxEntry[]; corruptIds: string[]; held: number }> {
    const tx = database.transaction("outbox", "readonly");
    const [values, keys] = await Promise.all([tx.store.getAll(), tx.store.getAllKeys()]);
    await tx.done;
    const entries: OutboxEntry[] = [];
    const corruptIds: string[] = [];
    let held = 0;
    values.forEach((value, index) => {
      const entry = parseEntry(value);
      if (entry && entry.id === keys[index]) entries.push(entry);
      else if (isFromNewerBuild(value)) held++;
      else corruptIds.push(String(keys[index]));
    });
    entries.sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
    return { entries, corruptIds, held };
  }

  const api: LocalDb = {
    name,

    readMirror: () =>
      wrapStorage(async () => {
        const database = await db();
        const tx = database.transaction("items", "readonly");
        const [values, keys] = await Promise.all([tx.store.getAll(), tx.store.getAllKeys()]);
        await tx.done;
        const rows: RemoteRow[] = [];
        const corruptIds: string[] = [];
        values.forEach((value, index) => {
          if (keys[index] === COVERAGE_ID) return;
          const row = parseRow(value);
          if (row && row.id === keys[index]) rows.push(row);
          else corruptIds.push(String(keys[index]));
        });
        if (corruptIds.length) {
          const del = database.transaction("items", "readwrite");
          await Promise.all(corruptIds.map((id) => del.store.delete(id)));
          await del.done;
        }
        return { rows, corruptIds };
      }),

    readSyncMeta: () =>
      wrapStorage(async () => {
        const database = await db();
        const tx = database.transaction(["meta", "items", "staging"], "readonly");
        const meta = tx.objectStore("meta");
        const [cursor, ready, stagingCursor, repairIds, lastSyncAt, coverage, stagingCoverage] = await Promise.all([
          meta.get("cursor"),
          meta.get("ready"),
          meta.get("stagingCursor"),
          meta.get("repairIds"),
          meta.get("lastSyncAt"),
          tx.objectStore("items").get(COVERAGE_ID),
          tx.objectStore("staging").get(COVERAGE_ID),
        ]);
        await tx.done;
        const parsed = syncMetaSchema.safeParse({
          cursor: cursor ?? 0,
          ready: ready ?? false,
          stagingCursor: stagingCursor ?? 0,
          repairIds: repairIds ?? [],
          lastSyncAt: lastSyncAt ?? null,
        });
        if (!parsed.success) return { ...DEFAULT_META, corrupt: true, covered: false };
        return {
          ...parsed.data,
          stagingCursor: readCoverage(stagingCoverage) === parsed.data.stagingCursor ? parsed.data.stagingCursor : 0,
          corrupt: false,
          covered: readCoverage(coverage) === parsed.data.cursor,
        };
      }),

    writePage: (target, rows, cursor) =>
      wrapStorage(async () => {
        const database = await db();
        const tx = database.transaction([target, "meta"], "readwrite");
        const store = tx.objectStore(target);
        const meta = tx.objectStore("meta");
        const covered = target === "staging" || readCoverage(await store.get(COVERAGE_ID)) !== null;
        await Promise.all([
          ...rows.map((row) => store.put(stripPending(row))),
          ...(covered ? [store.put(coverageAt(cursor))] : []),
          meta.put(cursor, target === "items" ? "cursor" : "stagingCursor"),
        ]);
        await tx.done;
      }),

    putMirrorRows: (rows) =>
      wrapStorage(async () => {
        if (!rows.length) return;
        const database = await db();
        const tx = database.transaction("items", "readwrite");
        await Promise.all(rows.map((row) => tx.store.put(stripPending(row))));
        await tx.done;
      }),

    deleteMirrorRows: (ids) =>
      wrapStorage(async () => {
        if (!ids.length) return;
        const database = await db();
        const tx = database.transaction("items", "readwrite");
        await Promise.all(ids.map((id) => tx.store.delete(id)));
        await tx.done;
      }),

    commitStaging: () =>
      wrapStorage(async () => {
        const database = await db();
        const tx = database.transaction(["items", "staging", "meta"], "readwrite");
        const items = tx.objectStore("items");
        const staging = tx.objectStore("staging");
        const meta = tx.objectStore("meta");
        const [rows, stagingCursor] = await Promise.all([staging.getAll(), meta.get("stagingCursor")]);
        const cursor = typeof stagingCursor === "number" ? stagingCursor : 0;
        await items.clear();
        await Promise.all([
          ...rows.map((row) => items.put(row)),
          items.put(coverageAt(cursor)),
          meta.put(cursor, "cursor"),
          meta.put(true, "ready"),
          meta.delete("stagingCursor"),
          staging.clear(),
        ]);
        await tx.done;
        return cursor;
      }),

    markMirrorCovered: (cursor) =>
      wrapStorage(async () => {
        const database = await db();
        const tx = database.transaction(["items", "meta"], "readwrite");
        await Promise.all([tx.objectStore("items").put(coverageAt(cursor)), tx.objectStore("meta").put(cursor, "cursor")]);
        await tx.done;
      }),

    resetMirror: () =>
      wrapStorage(async () => {
        const database = await db();
        const tx = database.transaction(["items", "staging", "meta"], "readwrite");
        const meta = tx.objectStore("meta");
        await Promise.all([
          tx.objectStore("items").clear(),
          tx.objectStore("staging").clear(),
          meta.delete("cursor"),
          meta.delete("ready"),
          meta.delete("stagingCursor"),
          meta.delete("repairIds"),
        ]);
        await tx.done;
      }),

    setRepairIds: (ids) =>
      wrapStorage(async () => {
        const database = await db();
        if (ids.length) await database.put("meta", ids, "repairIds");
        else await database.delete("meta", "repairIds");
      }),

    setLastSyncAt: (value) =>
      wrapStorage(async () => {
        const database = await db();
        await database.put("meta", value, "lastSyncAt");
      }),

    readOutbox: () =>
      wrapStorage(async () => {
        const database = await db();
        const result = await readOutboxRaw(database);
        if (result.corruptIds.length) {
          const tx = database.transaction("outbox", "readwrite");
          await Promise.all(result.corruptIds.map((id) => tx.store.delete(id)));
          await tx.done;
        }
        return result;
      }),

    outboxIds: () =>
      wrapStorage(async () => {
        const database = await db();
        const keys = await database.getAllKeys("outbox");
        return new Set(keys.map(String));
      }),

    enqueueAll: (queued) =>
      wrapStorage(async () => {
        const database = await db();
        const tx = database.transaction("outbox", "readwrite");
        const entries: OutboxEntry[] = [];
        try {
          for (const { change, baseRevision, order } of queued) {
            const existing = parseEntry(await tx.store.get(change.id));
            const deleted = change.deleted === true;
            const entry: OutboxEntry = existing
              ? {
                  ...existing,
                  collection: change.collection,
                  envelope: deleted ? null : change.envelope,
                  deleted,
                  clientUpdatedAt: change.clientUpdatedAt,
                  version: existing.version + 1,
                  failedCode: undefined,
                  touch: existing.touch === true && change.touch === true ? true : undefined,
                }
              : {
                  id: change.id,
                  collection: change.collection,
                  envelope: deleted ? null : change.envelope,
                  deleted,
                  clientUpdatedAt: change.clientUpdatedAt,
                  baseRevision,
                  order,
                  version: 1,
                  ...(change.touch === true ? { touch: true } : {}),
                };
            if (change.attachmentIds?.length && !deleted) entry.attachmentIds = change.attachmentIds;
            else delete entry.attachmentIds;
            if (entry.failedCode === undefined) delete entry.failedCode;
            if (entry.touch === undefined) delete entry.touch;
            await tx.store.put(entry);
            entries.push(entry);
          }
          await tx.done;
          return entries;
        } catch (error) {
          tx.done.catch(() => undefined);
          try {
            tx.abort();
          } catch {}
          throw error;
        }
      }),

    completeOutbox: (id, version, revision) =>
      wrapStorage(async () => {
        const database = await db();
        const tx = database.transaction("outbox", "readwrite");
        const entry = parseEntry(await tx.store.get(id));
        let outcome: OutboxCompletion;
        if (!entry) {
          await tx.store.delete(id);
          outcome = "missing";
        } else if (entry.version === version) {
          await tx.store.delete(id);
          outcome = "removed";
        } else {
          await tx.store.put({ ...entry, baseRevision: revision });
          outcome = "rebased";
        }
        await tx.done;
        return outcome;
      }),

    rebaseOutbox: (id, revision) =>
      wrapStorage(async () => {
        const database = await db();
        const tx = database.transaction("outbox", "readwrite");
        const entry = parseEntry(await tx.store.get(id));
        if (entry) await tx.store.put({ ...entry, baseRevision: revision });
        await tx.done;
      }),

    discardOutbox: (id, version) =>
      wrapStorage(async () => {
        const database = await db();
        const tx = database.transaction("outbox", "readwrite");
        const entry = parseEntry(await tx.store.get(id));
        const remove = !entry || entry.version === version;
        if (remove) await tx.store.delete(id);
        await tx.done;
        return remove;
      }),

    markOutboxFailed: (id, version, code) =>
      wrapStorage(async () => {
        const database = await db();
        const tx = database.transaction("outbox", "readwrite");
        const entry = parseEntry(await tx.store.get(id));
        if (entry && entry.version === version) await tx.store.put({ ...entry, failedCode: code });
        await tx.done;
      }),

    replaceOutbox: (id, version, next) =>
      wrapStorage(async () => {
        const database = await db();
        const tx = database.transaction("outbox", "readwrite");
        const entry = parseEntry(await tx.store.get(id));
        let replaced = false;
        if (entry && entry.version === version) {
          const updated: OutboxEntry = { ...entry, ...next, version: entry.version + 1 };
          delete updated.failedCode;
          if (!updated.touch) delete updated.touch;
          await tx.store.put(updated);
          replaced = true;
        } else if (entry) {
          await tx.store.put({ ...entry, baseRevision: next.baseRevision });
        }
        await tx.done;
        return replaced;
      }),

    discardFailedOutbox: () =>
      wrapStorage(async () => {
        const database = await db();
        const { entries } = await readOutboxRaw(database);
        const failed = entries.filter((entry) => entry.failedCode !== undefined);
        if (!failed.length) return [];
        const tx = database.transaction("outbox", "readwrite");
        await Promise.all(failed.map((entry) => tx.store.delete(entry.id)));
        await tx.done;
        return failed;
      }),

    resetFailedOutbox: () =>
      wrapStorage(async () => {
        const database = await db();
        const { entries } = await readOutboxRaw(database);
        const failed = entries.filter((entry) => entry.failedCode !== undefined);
        if (!failed.length) return 0;
        const tx = database.transaction("outbox", "readwrite");
        await Promise.all(
          failed.map((entry) => {
            const next = { ...entry };
            delete next.failedCode;
            return tx.store.put(next);
          }),
        );
        await tx.done;
        return failed.length;
      }),

    countOutbox: () =>
      wrapStorage(async () => {
        const database = await db();
        const { entries, held } = await readOutboxRaw(database);
        const failedEntries = entries.filter((entry) => entry.failedCode !== undefined);
        return {
          pending: entries.length - failedEntries.length + held,
          failed: failedEntries.length,
          failedCode: failedEntries[0]?.failedCode,
        };
      }),

    putAttachment: (record) =>
      wrapStorage(async () => {
        const parsed = attachmentRecordSchema.parse(record);
        const database = await db();
        await database.put("attachments", parsed);
      }),

    getAttachment: (id) =>
      wrapStorage(async () => {
        const database = await db();
        const value = await database.get("attachments", id);
        if (value === undefined) return null;
        const parsed = attachmentRecordSchema.safeParse(value);
        if (parsed.success && parsed.data.id === id && parsed.data.size === parsed.data.data.byteLength) {
          return parsed.data;
        }
        await database.delete("attachments", id);
        return null;
      }),

    deleteAttachment: (id) =>
      wrapStorage(async () => {
        const database = await db();
        await database.delete("attachments", id);
      }),

    attachmentIds: () =>
      wrapStorage(async () => {
        const database = await db();
        const keys = await database.getAllKeys("attachments");
        return new Set(keys.map(String));
      }),

    trimAttachments: (maxBytes) =>
      wrapStorage(async () => {
        const database = await db();
        const tx = database.transaction("attachments", "readwrite");
        const held: { key: string; size: number; cachedAt: string }[] = [];
        for (let cursor = await tx.store.openCursor(); cursor; cursor = await cursor.continue()) {
          const parsed = attachmentRecordSchema.safeParse(cursor.value);
          if (parsed.success) held.push({ key: cursor.key, size: parsed.data.size, cachedAt: parsed.data.cachedAt });
          else await cursor.delete();
        }
        let total = held.reduce((sum, entry) => sum + entry.size, 0);
        held.sort((a, b) => Date.parse(a.cachedAt) - Date.parse(b.cachedAt));
        for (const entry of held) {
          if (total <= maxBytes) break;
          await tx.store.delete(entry.key);
          total -= entry.size;
        }
        await tx.done;
      }),

    getQuery: (key) =>
      wrapStorage(async () => {
        const database = await db();
        return (await database.get("meta", `${QUERY_PREFIX}${key}`)) ?? null;
      }),

    putQuery: (key, value) =>
      wrapStorage(async () => {
        const database = await db();
        await database.put("meta", value, `${QUERY_PREFIX}${key}`);
      }),

    clearQueries: (prefix) =>
      wrapStorage(async () => {
        const database = await db();
        const tx = database.transaction("meta", "readwrite");
        const keys = await tx.store.getAllKeys();
        const base = `${QUERY_PREFIX}${prefix}`;
        const matches = (key: string) => (prefix ? key === base || key.startsWith(`${base}/`) : key.startsWith(QUERY_PREFIX));
        await Promise.all(keys.filter(matches).map((key) => tx.store.delete(key)));
        await tx.done;
      }),

    getSecurityEpoch: () =>
      wrapStorage(async () => {
        const database = await db();
        const value = await database.get("meta", "securityEpoch");
        return typeof value === "number" && Number.isSafeInteger(value) && value >= 1 ? value : null;
      }),

    setSecurityEpoch: (epoch) =>
      wrapStorage(async () => {
        const database = await db();
        await database.put("meta", epoch, "securityEpoch");
      }),

    getKeyring: () =>
      wrapStorage(async () => {
        const database = await db();
        const value = await database.get("meta", "keyring");
        if (value === undefined) return null;
        const parsed = cachedKeyringSchema.safeParse(value);
        if (parsed.success) return parsed.data;
        await database.delete("meta", "keyring");
        return null;
      }),

    putKeyring: (keyring) =>
      wrapStorage(async () => {
        const parsed = cachedKeyringSchema.parse(keyring);
        const database = await db();
        await database.put("meta", parsed, "keyring");
      }),

    deleteKeyring: () =>
      wrapStorage(async () => {
        const database = await db();
        await database.delete("meta", "keyring");
      }),

    clearMirror: () =>
      wrapStorage(async () => {
        const database = await db();
        const tx = database.transaction(["items", "staging", "attachments", "meta"], "readwrite");
        const meta = tx.objectStore("meta");
        const epoch = await meta.get("securityEpoch");
        const pendingDeletes = await meta.get(PENDING_DELETES_KEY);
        await Promise.all([
          tx.objectStore("items").clear(),
          tx.objectStore("staging").clear(),
          tx.objectStore("attachments").clear(),
          meta.clear(),
        ]);
        if (epoch !== undefined) await meta.put(epoch, "securityEpoch");
        if (pendingDeletes !== undefined) await meta.put(pendingDeletes, PENDING_DELETES_KEY);
        await tx.done;
      }),

    clearOfflineExtras: () =>
      wrapStorage(async () => {
        const database = await db();
        const tx = database.transaction(["attachments", "meta"], "readwrite");
        await Promise.all([tx.objectStore("attachments").clear(), tx.objectStore("meta").delete("keyring")]);
        await tx.done;
      }),

    getPendingAttachmentDeletes: () =>
      wrapStorage(async () => {
        const database = await db();
        const value = await database.get("meta", PENDING_DELETES_KEY);
        return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string" && PENDING_DELETE_ID.test(id)) : [];
      }),

    setPendingAttachmentDeletes: (ids) =>
      wrapStorage(async () => {
        const database = await db();
        const valid = [...new Set(ids)].filter((id) => PENDING_DELETE_ID.test(id));
        if (valid.length) await database.put("meta", valid, PENDING_DELETES_KEY);
        else await database.delete("meta", PENDING_DELETES_KEY);
      }),

    close() {
      const current = handle;
      handle = null;
      void current?.then((database) => database.close()).catch(() => {});
    },

    destroy: () =>
      wrapStorage(async () => {
        const current = handle;
        handle = null;
        if (current) (await current.catch(() => null))?.close();
        await deleteDB(name);
      }),
  };

  return api;
}
