import { encryptJson } from "@/lib/crypto/aead";
import { itemAad } from "@/lib/crypto/aad";
import type { LocalChange, RemoteChangeBatch, RemoteRow, SyncStatus, VaultCollection } from "@/lib/sync/types";
import type { StoreEngine, VaultStoreServices } from "@/lib/vault-store-core";

export const USER_ID = "8d0f6a3e-2b1c-4e5f-9a7b-1c2d3e4f5a6b";

export type FakeEngine = StoreEngine & {
  rows: Map<string, RemoteRow>;
  enqueued: LocalChange[];
  started: boolean;
  stopped: boolean;
  failNextSync: boolean;
  offlineReady: boolean;
  syncCalls: number;
  pullOnSync: RemoteRow[];
  emitRemote(rows: RemoteRow[], source?: RemoteChangeBatch["source"]): void;
};

let seq = 0;

export function remoteRow(id: string, collection: VaultCollection, envelope: RemoteRow["envelope"], extra: Partial<RemoteRow> = {}): RemoteRow {
  seq++;
  return {
    id,
    collection,
    envelope,
    revision: 1,
    deleted: envelope === null,
    key_version: 1,
    client_updated_at: "2026-11-01T10:00:00.000Z",
    updated_at: "2026-11-01T10:00:01.000Z",
    seq,
    ...extra,
  };
}

export async function encryptedRow(
  key: CryptoKey,
  collection: VaultCollection,
  data: Record<string, unknown>,
  options: { id?: string; createdAt?: string; accessedAt?: string; userId?: string; clientUpdatedAt?: string } = {}
): Promise<RemoteRow> {
  const id = options.id ?? (data.id as string);
  const payload = {
    v: 1,
    data,
    createdAt: options.createdAt ?? "2026-11-01T10:00:00.000Z",
    ...(options.accessedAt ? { accessedAt: options.accessedAt } : {}),
  };
  const envelope = await encryptJson(key, payload, itemAad(options.userId ?? USER_ID, collection, id));
  return remoteRow(id, collection, envelope, options.clientUpdatedAt ? { client_updated_at: options.clientUpdatedAt } : {});
}

export function createFakeEngine(initial: RemoteRow[] = []): FakeEngine {
  const statusListeners = new Set<(status: SyncStatus) => void>();
  const changeListeners = new Set<(batch: RemoteChangeBatch) => void>();
  let status: SyncStatus = { state: "idle", pending: 0, failed: 0, offlineReady: false };

  const publish = (patch: Partial<SyncStatus>) => {
    status = { ...status, ...patch, offlineReady: engine.offlineReady };
    for (const listener of statusListeners) listener(status);
  };

  const engine: FakeEngine = {
    rows: new Map(initial.map((row) => [row.id, row])),
    enqueued: [],
    started: false,
    stopped: false,
    failNextSync: false,
    offlineReady: false,
    syncCalls: 0,
    pullOnSync: [],
    get status() {
      return { ...status, offlineReady: engine.offlineReady };
    },
    start() {
      engine.started = true;
    },
    async stop() {
      engine.stopped = true;
    },
    async loadLocal() {
      return [...engine.rows.values()];
    },
    async enqueue(change) {
      engine.enqueued.push(change);
      publish({ pending: status.pending + 1 });
    },
    async enqueueAll(changes) {
      const before = engine.enqueued.length;
      try {
        for (const change of changes) await engine.enqueue(change);
      } catch (error) {
        engine.enqueued.length = before;
        throw error;
      }
    },
    async syncNow() {
      engine.syncCalls++;
      if (engine.failNextSync) {
        engine.failNextSync = false;
        publish({ state: "offline", error: "You're offline.", errorCode: "network" });
        return engine.status;
      }
      const pulled = engine.pullOnSync;
      engine.pullOnSync = [];
      if (pulled.length) engine.emitRemote(pulled);
      publish({ state: "idle", pending: 0, error: undefined, errorCode: undefined, lastSyncAt: "2026-11-28T12:00:00.000Z" });
      return engine.status;
    },
    subscribe(listener) {
      statusListeners.add(listener);
      return () => statusListeners.delete(listener);
    },
    onRemoteChanges(listener) {
      changeListeners.add(listener);
      return () => changeListeners.delete(listener);
    },
    emitRemote(rows, source = "pull") {
      for (const row of rows) engine.rows.set(row.id, row);
      for (const listener of changeListeners) listener({ source, rows, conflicts: [] });
    },
  };
  return engine;
}

export type FakeServices = VaultStoreServices & {
  revoked: string[];
  deletedAttachments: string[];
  created: { documents: string[]; expiresAt: Date; allowDownload: boolean; maxViews: number | null; password: string | null }[];
};

export function createFakeServices(): FakeServices {
  const services: FakeServices = {
    revoked: [],
    deletedAttachments: [],
    created: [],
    async createShareLink(input) {
      services.created.push({ ...input, documents: input.documents.map((doc) => doc.id) });
      return {
        id: "5b7c9d1e-3f40-4a5b-8c6d-7e8f9a0b1c2d",
        url: "https://vault.example/s/token#k=secret",
        expiresAt: input.expiresAt.toISOString(),
        allowDownload: input.allowDownload,
        maxViews: input.maxViews,
      };
    },
    async revokeShareLink(id) {
      services.revoked.push(id);
    },
    async deleteAttachment(id) {
      services.deletedAttachments.push(id);
    },
  };
  return services;
}
