import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { logError } from "@/lib/diagnostics/error-log";
import { sha256Hex } from "@/lib/crypto/aead";
import { AttachmentError, StorageFullError, UploadError } from "@/lib/files/errors";
import { openUploadStore, type QueuedUpload } from "@/lib/files/upload-store";
import { createLogger } from "@/lib/security/logger";
import type { Database, VaultUpsertResult } from "@/lib/supabase/database.types";
import { resolveConflict } from "@/lib/sync/conflict";
import { classifySyncError, isSessionEndedCode, SyncError, syncErrorMessage, type SyncErrorCode } from "@/lib/sync/errors";
import { openLocalDb, type LocalDb } from "@/lib/sync/local-db";
import { networkSource, type NetworkSource } from "@/lib/sync/network";
import { getOfflineEnabled as readOfflineFlag, setOfflineEnabled as writeOfflineFlag } from "@/lib/sync/offline-flag";
import { itemIdSchema, localChangeSchema, remoteRowSchema, upsertResultSchema } from "@/lib/sync/schema";
import { createIdbKeyringCache, type KeyringCache } from "@/lib/vault/keyring-cache";
import { notifyKeyringChange, type SharedKeyringCheck } from "@/lib/vault/keyring-signal";
import type {
  CachedKeyring,
  ClearLocalResult,
  LocalChange,
  OutboxEntry,
  RemoteChangeBatch,
  RemoteRow,
  SecurityResetReason,
  SyncConflict,
  SyncStatus,
} from "@/lib/sync/types";

export type SyncSupabaseClient = Pick<SupabaseClient<Database>, "rpc" | "from" | "channel" | "removeChannel">;

export type SyncEngineOptions = {
  userId: string;
  supabase: SyncSupabaseClient;
  offlineEnabled: boolean;
  persistMirror?: boolean;
  attachmentCacheBytes?: number;
  recentKeyring?: (since: number) => Promise<SharedKeyringCheck | null | undefined> | null;
  pageSize?: number;
  intervalMs?: number;
  liveIntervalMs?: number;
  fallbackIntervalMs?: number;
  backoffBaseMs?: number;
  backoffMaxMs?: number;
  debounceMs?: number;
  realtime?: boolean;
  persistOfflineFlag?: boolean;
  securityChecks?: boolean;
  securityCheckMs?: number;
  wakeThrottleMs?: number;
  uploadQueued?: (upload: QueuedUpload) => Promise<void>;
  keyringCache?: Pick<KeyringCache, "delete"> | null;
  isOnline?: () => boolean;
  network?: NetworkSource;
  now?: () => Date;
  random?: () => number;
};

export type SyncEngine = {
  start(): void;
  stop(): Promise<void>;
  loadLocal(): Promise<RemoteRow[]>;
  enqueue(change: LocalChange): Promise<void>;
  /** Queues every change in one transaction: all of them are saved, or none. */
  enqueueAll(changes: readonly LocalChange[]): Promise<void>;
  enqueueUpload(upload: QueuedUpload): Promise<boolean>;
  removeUpload(id: string): Promise<boolean>;
  syncNow(): Promise<SyncStatus>;
  readonly status: SyncStatus;
  readonly offlineEnabled: boolean;
  subscribe(listener: (status: SyncStatus) => void): () => void;
  onRemoteChanges(listener: (batch: RemoteChangeBatch) => void): () => void;
  onSecurityReset(listener: (reason: SecurityResetReason) => void): () => void;
  discardFailedChanges(): Promise<number>;
  cachedAttachmentIds(): Promise<Set<string>>;
  setOfflineEnabled(enabled: boolean): Promise<void>;
  clearLocal(options?: { force?: boolean }): Promise<ClearLocalResult>;
  cacheAttachment(id: string, data: Uint8Array): Promise<boolean>;
  getCachedAttachment(id: string, expectedSha256?: string): Promise<Uint8Array | null>;
  removeCachedAttachment(id: string): Promise<void>;
  cacheKeyring(keyring: CachedKeyring): Promise<boolean>;
  getCachedKeyring(): Promise<CachedKeyring | null>;
  pendingAttachmentDeletes(): Promise<string[]>;
  setPendingAttachmentDeletes(ids: string[]): Promise<void>;
  readQuery(key: string): Promise<unknown>;
  writeQuery(key: string, value: unknown): Promise<void>;
  clearQueries(prefix?: string): Promise<void>;
};

export const SYNC_ROW_COLUMNS = "id,collection,envelope,revision,deleted,key_version,client_updated_at,updated_at,seq";

const DEFAULTS = {
  pageSize: 500,
  intervalMs: 60_000,
  backoffBaseMs: 1_000,
  backoffMaxMs: 60_000,
  debounceMs: 250,
  securityCheckMs: 5 * 60_000,
  wakeThrottleMs: 5_000,
  liveIntervalMs: 10 * 60_000,
  fallbackIntervalMs: 3 * 60_000,
  attachmentCacheBytes: 64 * 1024 * 1024,
};
const MAX_PUSH_PASSES = 5;
const REFETCH_CHUNK = 100;
const LIVE_WAKE_THROTTLE_MS = 60_000;
const SHARED_KEYRING_MS = 5_000;

const log = createLogger("sync");

function sameRow(a: RemoteRow, b: RemoteRow): boolean {
  return a.seq === b.seq && a.revision === b.revision && a.deleted === b.deleted;
}

export function overlayOutbox(known: ReadonlyMap<string, RemoteRow>, entries: readonly OutboxEntry[]): RemoteRow[] {
  const rows = new Map<string, RemoteRow>(known);
  for (const entry of entries) {
    const base = known.get(entry.id);
    rows.set(entry.id, {
      id: entry.id,
      collection: entry.collection,
      envelope: entry.deleted ? null : entry.envelope,
      deleted: entry.deleted,
      revision: base?.revision ?? entry.baseRevision,
      key_version: base?.key_version ?? 1,
      client_updated_at: entry.clientUpdatedAt,
      updated_at: base?.updated_at ?? entry.clientUpdatedAt,
      seq: base?.seq ?? 0,
      pending: true,
    });
  }
  return [...rows.values()];
}

export function createSyncEngine(options: SyncEngineOptions): SyncEngine {
  const { userId, supabase } = options;
  const pageSize = options.pageSize ?? DEFAULTS.pageSize;
  const intervalMs = options.intervalMs ?? DEFAULTS.intervalMs;
  const liveIntervalMs = options.liveIntervalMs ?? DEFAULTS.liveIntervalMs;
  const fallbackIntervalMs = options.fallbackIntervalMs ?? DEFAULTS.fallbackIntervalMs;
  const attachmentCacheBytes = options.attachmentCacheBytes ?? DEFAULTS.attachmentCacheBytes;
  const backoffBaseMs = options.backoffBaseMs ?? DEFAULTS.backoffBaseMs;
  const backoffMaxMs = options.backoffMaxMs ?? DEFAULTS.backoffMaxMs;
  const debounceMs = options.debounceMs ?? DEFAULTS.debounceMs;
  const network = options.network ?? networkSource();
  const isOnline = options.isOnline ?? network.isOnline;
  const now = options.now ?? (() => new Date());
  const random = options.random ?? Math.random;
  const securityChecks = options.securityChecks !== false;
  const securityCheckMs = options.securityCheckMs ?? DEFAULTS.securityCheckMs;
  const wakeThrottleMs = options.wakeThrottleMs ?? DEFAULTS.wakeThrottleMs;
  const keyringCache = options.keyringCache === undefined ? createIdbKeyringCache() : options.keyringCache;
  const localDb: LocalDb = openLocalDb(userId);
  const uploads = openUploadStore(userId);
  const rejectedUploads = new Map<string, SyncErrorCode>();
  let activeUpload: string | null = null;

  let offline = options.offlineEnabled;
  let persistMirror = options.persistMirror === true;
  const mirroring = () => offline || persistMirror;
  let cursorVerified = false;
  let live = false;
  let securityDueAt = 0;
  let known = new Map<string, RemoteRow>();
  let cursor = 0;
  let hasPulled = false;
  let mirrorReady = false;
  let refill: "none" | "due" | "running" = "none";
  let loaded = false;
  let repairIds = new Set<string>();
  let pendingConflicts: SyncConflict[] = [];
  let lastOrder = 0;
  let failureStreak = 0;
  let halted: SyncErrorCode | null = null;
  let securityDue = true;
  let lastSecurityCheck = Number.NEGATIVE_INFINITY;
  let lastCycleAt = Number.NEGATIVE_INFINITY;

  let status: SyncStatus = { state: "idle", pending: 0, failed: 0, offlineReady: false };
  const statusListeners = new Set<(status: SyncStatus) => void>();
  const changeListeners = new Set<(batch: RemoteChangeBatch) => void>();
  const resetListeners = new Set<(reason: SecurityResetReason) => void>();

  let started = false;
  let stopped = false;
  let intervalTimer: ReturnType<typeof setInterval> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let soonTimer: ReturnType<typeof setTimeout> | null = null;
  let channel: RealtimeChannel | null = null;
  let detachWindow: (() => void) | null = null;

  let tail: Promise<unknown> = Promise.resolve();
  function exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = tail.then(fn);
    tail = run.catch(() => undefined);
    return run;
  }

  function withCrossTabLock<T>(fn: () => Promise<T>): Promise<T> {
    const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
    if (locks && typeof locks.request === "function") {
      return locks.request(`vault-sync:${userId}`, () => fn()) as Promise<T>;
    }
    return fn();
  }

  function publish(next: SyncStatus) {
    const prev = status;
    if (
      prev.state === next.state &&
      prev.pending === next.pending &&
      prev.failed === next.failed &&
      prev.lastSyncAt === next.lastSyncAt &&
      prev.error === next.error &&
      prev.errorCode === next.errorCode &&
      prev.offlineReady === next.offlineReady &&
      prev.localReady === next.localReady
    ) {
      return;
    }
    status = next;
    for (const listener of statusListeners) {
      try {
        listener(next);
      } catch {
        log.warn("Sync status listener failed");
      }
    }
  }

  function patchStatus(patch: Partial<SyncStatus>) {
    const next: SyncStatus = { ...status, ...patch, offlineReady: offline && mirrorReady, localReady: mirroring() && mirrorReady };
    if (next.error === undefined) delete next.error;
    if (next.errorCode === undefined) delete next.errorCode;
    if (next.lastSyncAt === undefined) delete next.lastSyncAt;
    publish(next);
  }

  function emit(batch: RemoteChangeBatch) {
    if (!batch.rows.length && !batch.conflicts.length) return;
    for (const listener of changeListeners) {
      try {
        listener(batch);
      } catch {
        log.warn("Remote change listener failed");
      }
    }
  }

  async function countPending(): Promise<{ pending: number; failed: number; failedCode?: SyncErrorCode }> {
    const counts = await localDb.countOutbox();
    const ids = await uploads.ids();
    const rejected = ids.filter((id) => rejectedUploads.has(id));
    return {
      pending: counts.pending + ids.length - rejected.length,
      failed: counts.failed + rejected.length,
      failedCode: counts.failedCode ?? (rejected.length ? rejectedUploads.get(rejected[0]) : undefined),
    };
  }

  async function uploadPhase(): Promise<{ uploaded: number; failure: SyncError | null }> {
    let uploaded = 0;
    let failure: SyncError | null = null;
    if (!options.uploadQueued) return { uploaded, failure };
    for (const id of await uploads.ids()) {
      if (stopped) break;
      if (rejectedUploads.has(id)) continue;
      activeUpload = id;
      try {
        const upload = await uploads.get(id);
        if (!upload) continue;
        await options.uploadQueued(upload);
        await cacheCiphertext(id, upload.ciphertext).catch(() => false);
        await uploads.delete(id);
        uploaded++;
      } catch (error) {
        if (error instanceof StorageFullError) rejectedUploads.set(id, "quota_exceeded");
        else if (error instanceof AttachmentError && !error.retryable) rejectedUploads.set(id, "invalid_item");
        else {
          const unreachable = error instanceof UploadError && error.code === "network";
          failure = unreachable ? new SyncError("network") : error instanceof UploadError ? new SyncError("server") : classifySyncError(error);
          break;
        }
        log.warn("A queued file was rejected by the server");
      } finally {
        activeUpload = null;
      }
    }
    return { uploaded, failure };
  }

  async function cacheCiphertext(id: string, data: Uint8Array): Promise<boolean> {
    const allowed = () => !stopped && (offline || (persistMirror && data.byteLength <= attachmentCacheBytes));
    if (!allowed()) return false;
    const sha256 = await sha256Hex(data as Uint8Array<ArrayBuffer>);
    if (!allowed()) return false;
    await localDb.putAttachment({ id, data, sha256, size: data.byteLength, cachedAt: now().toISOString() });
    if (!offline) await localDb.trimAttachments(attachmentCacheBytes);
    return true;
  }

  async function refreshCounts(): Promise<{ pending: number; failed: number; failedCode?: SyncError["code"] }> {
    try {
      const counts = await countPending();
      patchStatus({ pending: counts.pending, failed: counts.failed });
      return counts;
    } catch {
      return { pending: status.pending, failed: status.failed };
    }
  }

  function parseRow(value: unknown): RemoteRow | null {
    const parsed = remoteRowSchema.safeParse(value);
    return parsed.success ? (parsed.data as RemoteRow) : null;
  }

  async function persistRepairIds() {
    if (mirroring() && mirrorReady) await localDb.setRepairIds([...repairIds]);
  }

  async function loadMirror() {
    const meta = await localDb.readSyncMeta();
    if (meta.corrupt) {
      log.warn("Local mirror metadata was unreadable; rebuilding");
      await localDb.resetMirror();
      mirrorReady = false;
      return;
    }
    if (meta.lastSyncAt && !status.lastSyncAt) patchStatus({ lastSyncAt: meta.lastSyncAt });
    if (!meta.ready) {
      mirrorReady = false;
      return;
    }
    const { rows, corruptIds } = await localDb.readMirror();
    for (const row of rows) {
      const prev = known.get(row.id);
      if (!prev || prev.seq <= row.seq) known.set(row.id, row);
    }
    for (const id of meta.repairIds) repairIds.add(id);
    for (const id of corruptIds) repairIds.add(id);
    mirrorReady = true;
    if (corruptIds.length) {
      log.warn("Dropped corrupt rows from local mirror", { count: corruptIds.length });
      await persistRepairIds();
    }
    cursor = hasPulled ? Math.min(cursor, meta.cursor) : meta.cursor;
    refill = meta.covered ? "none" : "due";
  }

  async function ensureLoaded() {
    if (loaded) return;
    const { corruptIds } = await localDb.readOutbox();
    if (corruptIds.length) log.warn("Dropped unreadable pending changes", { count: corruptIds.length });
    if (mirroring()) {
      try {
        await loadMirror();
      } catch (error) {
        if (!(await dropPersistence(error))) throw error;
      }
    }
    loaded = true;
  }

  async function dropPersistence(error: unknown): Promise<boolean> {
    const { code } = classifySyncError(error);
    if (offline || !persistMirror || (code !== "local_quota" && code !== "local_storage")) return false;
    log.warn("Encrypted device cache unavailable; continuing in memory", { code });
    persistMirror = false;
    mirrorReady = false;
    await localDb.clearMirror().catch(() => undefined);
    return true;
  }

  async function upsert(entry: OutboxEntry): Promise<VaultUpsertResult> {
    let response;
    try {
      response = await supabase.rpc("vault_upsert_item", {
        p_id: entry.id,
        p_collection: entry.collection,
        p_envelope: entry.deleted ? null : entry.envelope,
        p_base_revision: entry.baseRevision,
        p_deleted: entry.deleted,
        p_client_updated_at: entry.clientUpdatedAt,
      });
    } catch (error) {
      throw classifySyncError(error);
    }
    if (response.error) {
      throw classifySyncError({
        message: response.error.message,
        code: response.error.code,
        status: response.status,
      });
    }
    const parsed = upsertResultSchema.safeParse(response.data);
    if (!parsed.success) throw new SyncError("server");
    return parsed.data as VaultUpsertResult;
  }

  async function rememberPushed(entry: OutboxEntry, result: VaultUpsertResult) {
    const prev = known.get(entry.id);
    const row = parseRow({
      id: entry.id,
      collection: entry.collection,
      envelope: result.server_envelope,
      deleted: result.server_deleted ?? entry.deleted,
      revision: result.revision,
      key_version: prev?.key_version ?? 1,
      client_updated_at: result.server_client_updated_at,
      updated_at: now().toISOString(),
      seq: result.seq,
    });
    if (!row || (prev && prev.seq > row.seq)) return;
    if (mirroring() && mirrorReady) await localDb.putMirrorRows([row]);
    known.set(row.id, row);
  }

  async function preserveLoser(entry: OutboxEntry, conflict: VaultUpsertResult): Promise<boolean> {
    const serverDeleted = conflict.server_deleted === true;
    if (!serverDeleted && !conflict.server_envelope) return false;
    let written: VaultUpsertResult;
    try {
      written = await upsert({ ...entry, baseRevision: conflict.revision });
    } catch (error) {
      const failure = classifySyncError(error);
      if (!failure.permanent) throw failure;
      return false;
    }
    if (written.status !== "ok") return false;
    await localDb.replaceOutbox(entry.id, entry.version, {
      envelope: serverDeleted ? null : conflict.server_envelope,
      deleted: serverDeleted,
      clientUpdatedAt: conflict.server_client_updated_at ?? entry.clientUpdatedAt,
      baseRevision: written.revision,
      touch: true,
    });
    return true;
  }

  async function pushPhase() {
    for (let pass = 0; pass < MAX_PUSH_PASSES; pass++) {
      const { entries } = await localDb.readOutbox();
      const queuedFiles = new Set(await uploads.ids());
      const active = entries.filter(
        (entry) => entry.failedCode === undefined && !entry.attachmentIds?.some((id) => queuedFiles.has(id)),
      );
      if (!active.length) return;
      let again = false;

      for (const entry of active) {
        let result: VaultUpsertResult;
        try {
          result = await upsert(entry);
        } catch (error) {
          const failure = classifySyncError(error);
          if (!failure.permanent) throw failure;
          await localDb.markOutboxFailed(entry.id, entry.version, failure.code);
          log.warn("A pending change was rejected by the server", { code: failure.code });
          logError("sync", failure);
          continue;
        }

        if (result.status === "ok") {
          const outcome = await localDb.completeOutbox(entry.id, entry.version, result.revision);
          await rememberPushed(entry, result);
          if (outcome === "rebased") again = true;
          continue;
        }

        if (result.revision === 0) {
          if (entry.baseRevision === 0) throw new SyncError("server");
          await localDb.rebaseOutbox(entry.id, 0);
          again = true;
          continue;
        }

        const winner = resolveConflict(entry.clientUpdatedAt, result.server_client_updated_at);
        const conflict: SyncConflict = {
          id: entry.id,
          collection: entry.collection,
          winner,
          localClientUpdatedAt: entry.clientUpdatedAt,
          serverClientUpdatedAt: result.server_client_updated_at,
          serverRevision: result.revision,
        };
        if (entry.touch) conflict.minor = true;
        pendingConflicts.push(conflict);
        if (winner === "local") {
          await localDb.rebaseOutbox(entry.id, result.revision);
          again = true;
        } else if (!entry.touch && !entry.deleted && (await preserveLoser(entry, result))) {
          conflict.preserved = true;
          repairIds.add(entry.id);
          await persistRepairIds();
          again = true;
        } else {
          const removed = await localDb.discardOutbox(entry.id, entry.version);
          repairIds.add(entry.id);
          await persistRepairIds();
          if (!removed) again = true;
        }
      }

      if (!again) return;
    }
  }

  async function fetchByIds(ids: string[]): Promise<RemoteRow[]> {
    const rows: RemoteRow[] = [];
    for (let i = 0; i < ids.length; i += REFETCH_CHUNK) {
      const chunk = ids.slice(i, i + REFETCH_CHUNK);
      let response;
      try {
        response = await supabase.from("vault_items").select(SYNC_ROW_COLUMNS).eq("user_id", userId).in("id", chunk);
      } catch (error) {
        throw classifySyncError(error);
      }
      if (response.error) {
        throw classifySyncError({
          message: response.error.message,
          code: response.error.code,
          status: response.status,
        });
      }
      if (!Array.isArray(response.data)) throw new SyncError("server");
      for (const value of response.data as unknown[]) {
        const row = parseRow(value);
        if (row) rows.push(row);
      }
    }
    return rows;
  }

  async function repairPhase() {
    const ids = [...repairIds].filter((id) => itemIdSchema.safeParse(id).success);
    const conflicts = pendingConflicts;
    if (!ids.length) {
      repairIds.clear();
      pendingConflicts = [];
      emit({ source: "conflict", rows: [], conflicts });
      return;
    }
    let fetched: RemoteRow[];
    try {
      fetched = await fetchByIds(ids);
    } catch (error) {
      pendingConflicts = [];
      emit({ source: "conflict", rows: [], conflicts });
      throw error;
    }
    const applied: RemoteRow[] = [];
    for (const row of fetched) {
      const prev = known.get(row.id);
      if (!prev || prev.seq <= row.seq) applied.push(row);
    }
    if (mirroring() && mirrorReady) await localDb.putMirrorRows(applied);
    for (const row of applied) known.set(row.id, row);
    repairIds = new Set();
    await persistRepairIds();
    pendingConflicts = [];
    const pendingIds = await localDb.outboxIds();
    emit({
      source: conflicts.length ? "conflict" : "repair",
      rows: applied.filter((row) => !pendingIds.has(row.id)),
      conflicts,
    });
  }

  function notifyReset(reason: SecurityResetReason) {
    for (const listener of resetListeners) {
      try {
        listener(reason);
      } catch {
        log.warn("Security reset listener failed");
      }
    }
  }

  async function wipeOfflineSecrets(includeMirror: boolean) {
    if (includeMirror) {
      await localDb.clearMirror().catch(() => undefined);
      mirrorReady = false;
    } else {
      await localDb.deleteKeyring().catch(() => undefined);
    }
    await keyringCache?.delete(userId).catch(() => undefined);
  }

  async function securityPhase(force: boolean) {
    if (!securityChecks) return;
    const at = Date.now();
    if (!force && !securityDue && at - lastSecurityCheck < securityCheckMs) return;
    const shared = await options.recentKeyring?.(Math.max(securityDueAt, at - SHARED_KEYRING_MS));
    if (shared) {
      securityDue = false;
      lastSecurityCheck = at;
      await applySecurityEpoch(shared.unlockEpoch);
      return;
    }
    let response;
    try {
      response = await supabase.from("vault_keyring").select("unlock_epoch").eq("user_id", userId).maybeSingle();
    } catch (error) {
      throw classifySyncError(error);
    }
    if (response.error) {
      const failure = classifySyncError({ message: response.error.message, code: response.error.code, status: response.status });
      if (failure.code === "network" || isSessionEndedCode(failure.code)) throw failure;
      return;
    }
    securityDue = false;
    lastSecurityCheck = at;
    const row = response.data as { unlock_epoch?: unknown } | null;
    if (!row) {
      let active;
      try {
        active = await supabase.rpc("vault_session_active");
      } catch (error) {
        throw classifySyncError(error);
      }
      if (!active.error && active.data === false) throw new SyncError("session_revoked");
      return;
    }
    await applySecurityEpoch(row.unlock_epoch);
  }

  async function applySecurityEpoch(epoch: unknown) {
    if (typeof epoch !== "number" || !Number.isSafeInteger(epoch) || epoch < 1) return;
    const stored = await localDb.getSecurityEpoch();
    if (stored === epoch) return;
    if (stored !== null && epoch > stored) {
      log.warn("Vault keys changed on another device; clearing cached keys");
      await wipeOfflineSecrets(false);
      notifyReset("keyring_changed");
    }
    await localDb.setSecurityEpoch(epoch);
  }

  async function fetchPage(from: number): Promise<{ rows: RemoteRow[]; next: number; rawCount: number }> {
    let response;
    try {
      response = await supabase
        .from("vault_items")
        .select(SYNC_ROW_COLUMNS)
        .eq("user_id", userId)
        .gt("seq", from)
        .order("seq", { ascending: true })
        .limit(pageSize);
    } catch (error) {
      throw classifySyncError(error);
    }
    if (response.error) {
      throw classifySyncError({
        message: response.error.message,
        code: response.error.code,
        status: response.status,
      });
    }
    if (!Array.isArray(response.data)) throw new SyncError("server");
    const raw = response.data as unknown[];
    const rows: RemoteRow[] = [];
    let next = from;
    let invalid = 0;
    for (const value of raw) {
      const seq = typeof value === "object" && value !== null ? (value as { seq?: unknown }).seq : undefined;
      if (typeof seq === "number" && Number.isSafeInteger(seq) && seq > next) next = seq;
      const row = parseRow(value);
      if (row) rows.push(row);
      else invalid++;
    }
    if (invalid) log.warn("Skipped malformed rows from server", { count: invalid });
    if (raw.length && next === from) throw new SyncError("server");
    return { rows, next, rawCount: raw.length };
  }

  async function initializeMirror() {
    const meta = await localDb.readSyncMeta();
    if (meta.corrupt) await localDb.resetMirror();
    let from = meta.corrupt ? 0 : meta.stagingCursor;
    for (;;) {
      const page = await fetchPage(from);
      if (page.rawCount === 0) break;
      await localDb.writePage("staging", page.rows, page.next);
      from = page.next;
      if (page.rawCount < pageSize) break;
    }
    const committedCursor = await localDb.commitStaging();
    mirrorReady = true;
    refill = "none";
    const { rows, corruptIds } = await localDb.readMirror();
    for (const id of corruptIds) repairIds.add(id);
    await persistRepairIds();
    const changed: RemoteRow[] = [];
    for (const row of rows) {
      const prev = known.get(row.id);
      if (prev && prev.seq >= row.seq) continue;
      known.set(row.id, row);
      changed.push(row);
    }
    cursor = committedCursor;
    const pendingIds = await localDb.outboxIds();
    emit({ source: "pull", rows: changed.filter((row) => !pendingIds.has(row.id)), conflicts: [] });
  }

  async function rebuildIfRewound(): Promise<boolean> {
    let active;
    try {
      active = await supabase.rpc("vault_session_active");
    } catch (error) {
      throw classifySyncError(error);
    }
    if (active.error) return false;
    if (active.data !== true) throw new SyncError("session_revoked");
    log.warn("The server is older than the local copy; rebuilding");
    const previous = known;
    await localDb.resetMirror();
    known = new Map();
    cursor = 0;
    mirrorReady = false;
    repairIds = new Set();
    await initializeMirror();
    const at = now().toISOString();
    const pendingIds = await localDb.outboxIds();
    const gone = [...previous.values()]
      .filter((row) => !known.has(row.id) && !pendingIds.has(row.id))
      .map((row): RemoteRow => ({ ...row, envelope: null, deleted: true, updated_at: at, seq: 0 }));
    emit({ source: "repair", rows: gone, conflicts: [] });
    return true;
  }

  // The mirror was last written by a build that doesn't know every collection, and such a build moves its cursor past
  // the rows it skips. Read everything once more from the start. The saved cursor only changes when that finishes, so
  // an interrupted refill starts again, and the mirror stays usable offline meanwhile.
  async function startRefill(): Promise<boolean> {
    if (cursor > 0 && !hasPulled && (await fetchPage(cursor - 1)).rawCount === 0) return rebuildIfRewound();
    cursorVerified = true;
    cursor = 0;
    refill = "running";
    return true;
  }

  async function pullPhase() {
    if (refill === "due" && !(await startRefill())) return;
    for (;;) {
      const verifying = !cursorVerified && !hasPulled && cursor > 0 && mirroring() && mirrorReady;
      const page = await fetchPage(verifying ? cursor - 1 : cursor);
      cursorVerified = true;
      if (page.rawCount === 0) {
        if (verifying) await rebuildIfRewound();
        break;
      }
      const applied: RemoteRow[] = [];
      const changed: RemoteRow[] = [];
      for (const row of page.rows) {
        const prev = known.get(row.id);
        if (prev && prev.seq > row.seq) continue;
        applied.push(row);
        if (!prev || !sameRow(prev, row)) changed.push(row);
      }
      if (mirroring() && mirrorReady) {
        if (refill === "running") await localDb.putMirrorRows(applied);
        else await localDb.writePage("items", applied, page.next);
      }
      for (const row of applied) known.set(row.id, row);
      cursor = page.next;
      hasPulled = true;
      const pendingIds = await localDb.outboxIds();
      emit({ source: "pull", rows: changed.filter((row) => !pendingIds.has(row.id)), conflicts: [] });
      if (page.rawCount < pageSize) break;
    }
    if (refill === "running") {
      if (mirroring() && mirrorReady) await localDb.markMirrorCovered(cursor);
      refill = "none";
    }
    hasPulled = true;
  }

  function clearRetry() {
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
  }

  function scheduleRetry() {
    clearRetry();
    if (!started) return;
    const exponential = Math.min(backoffMaxMs, backoffBaseMs * 2 ** Math.max(0, failureStreak - 1));
    const delay = Math.round(exponential * (0.5 + random() * 0.5));
    retryTimer = setTimeout(() => {
      retryTimer = null;
      void requestSync(false);
    }, delay);
  }

  function scheduleSoon() {
    if (!started) return;
    if (soonTimer) clearTimeout(soonTimer);
    soonTimer = setTimeout(() => {
      soonTimer = null;
      void requestSync(false);
    }, debounceMs);
  }

  async function needsFullSync(): Promise<boolean> {
    if (!offline) return true;
    await ensureLoaded();
    return !mirrorReady || refill !== "none";
  }

  async function runCycle(manual: boolean, wake: boolean, full: boolean) {
    if (stopped) return;
    if (halted && !manual && !(wake && halted === "auth")) return;
    if (!isOnline()) {
      await refreshCounts();
      patchStatus({ state: "offline", error: syncErrorMessage("network"), errorCode: "network" });
      return;
    }
    let pushOnly = false;
    if (!manual && !full) {
      try {
        pushOnly = !(await needsFullSync());
      } catch {
        pushOnly = false;
      }
    }
    if (pushOnly) {
      const counts = await refreshCounts();
      if (counts.pending === 0) {
        if (status.state === "offline") patchStatus({ state: "idle", error: undefined, errorCode: undefined });
        return;
      }
    }
    patchStatus({ state: "syncing" });
    lastCycleAt = Date.now();
    try {
      await withCrossTabLock(async () => {
        await ensureLoaded();
        if (pushOnly) {
          await pushPhase();
          await repairPhase();
          const { uploaded, failure } = await uploadPhase();
          if (uploaded) await pushPhase();
          if (failure) throw failure;
          return;
        }
        await securityPhase(manual || wake || halted !== null);
        if (manual) {
          await localDb.resetFailedOutbox();
          rejectedUploads.clear();
        }
        await pushPhase();
        await repairPhase();
        const pull = async () => {
          if (mirroring() && !mirrorReady) await initializeMirror();
          await pullPhase();
        };
        try {
          await pull();
        } catch (error) {
          if (!(await dropPersistence(error))) throw error;
          await pull();
        }
        const { uploaded, failure } = await uploadPhase();
        if (uploaded) {
          await pushPhase();
          await pull();
        }
        if (failure) throw failure;
      });
      failureStreak = 0;
      halted = null;
      clearRetry();
      const at = pushOnly ? status.lastSyncAt : now().toISOString();
      if (!pushOnly && at && mirroring() && mirrorReady) await localDb.setLastSyncAt(at);
      const counts = await countPending();
      const failedCode = counts.failed ? (counts.failedCode ?? "invalid_item") : undefined;
      if (!pushOnly && manual && offline) notifyKeyringChange(userId);
      patchStatus({
        state: failedCode ? "error" : "idle",
        pending: counts.pending,
        failed: counts.failed,
        lastSyncAt: at,
        error: failedCode ? syncErrorMessage(failedCode) : undefined,
        errorCode: failedCode,
      });
    } catch (error) {
      const failure = classifySyncError(error);
      failureStreak++;
      if (isSessionEndedCode(failure.code)) {
        clearRetry();
        if (failure.code === "session_revoked" && halted !== "session_revoked") {
          await wipeOfflineSecrets(true);
          notifyReset("session_revoked");
        }
        halted = failure.code;
      } else {
        scheduleRetry();
      }
      log.warn("Sync attempt failed", { code: failure.code, attempt: failureStreak });
      if (failure.code !== "network" && !isSessionEndedCode(failure.code)) logError("sync", failure);
      await refreshCounts();
      patchStatus({
        state: failure.code === "network" ? "offline" : "error",
        error: failure.message,
        errorCode: failure.code,
      });
    }
  }

  let queued: Promise<SyncStatus> | null = null;
  let queuedManual = false;
  let queuedWake = false;
  let queuedFull = false;
  function requestSync(manual: boolean, wake = false, full = false): Promise<SyncStatus> {
    if (manual) queuedManual = true;
    if (wake) queuedWake = true;
    if (full) queuedFull = true;
    if (queued) return queued;
    const run = exclusive(async () => {
      queued = null;
      const isManual = queuedManual;
      const isWake = queuedWake;
      const isFull = queuedFull;
      queuedManual = false;
      queuedWake = false;
      queuedFull = false;
      await runCycle(isManual, isWake, isFull);
      return status;
    });
    queued = run;
    return run;
  }

  function subscribeRealtime() {
    if (channel || offline || options.realtime === false || typeof supabase.channel !== "function") return;
    try {
      channel = supabase
        .channel(`vault-items:${userId}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "vault_items", filter: `user_id=eq.${userId}` },
          (payload?: { new?: unknown }) => {
            const row = payload?.new as { id?: unknown; seq?: unknown } | undefined;
            const held = typeof row?.id === "string" ? known.get(row.id) : undefined;
            if (held && typeof row?.seq === "number" && held.seq >= row.seq) return;
            scheduleSoon();
          },
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "vault_keyring", filter: `user_id=eq.${userId}` },
          () => {
            securityDue = true;
            securityDueAt = Date.now();
            notifyKeyringChange(userId);
            scheduleSoon();
          },
        )
        .subscribe((state) => {
          live = state === "SUBSCRIBED";
          if (live) scheduleSoon();
        });
    } catch {
      channel = null;
      log.warn("Realtime updates unavailable; relying on polling");
    }
  }

  function unsubscribeRealtime() {
    const current = channel;
    channel = null;
    live = false;
    if (!current) return;
    try {
      void supabase.removeChannel(current).catch(() => undefined);
    } catch {
      log.warn("Realtime channel cleanup failed");
    }
  }

  function wakeGapMs() {
    return live ? Math.max(wakeThrottleMs, LIVE_WAKE_THROTTLE_MS) : wakeThrottleMs;
  }

  function onInterval() {
    if (status.pending === 0 && typeof document !== "undefined" && document.visibilityState === "hidden") return;
    if (status.state === "idle" && status.pending === 0 && Date.now() - lastCycleAt < (live ? liveIntervalMs : fallbackIntervalMs)) return;
    void requestSync(false);
  }

  function attachWindow() {
    const onNetwork = (online: boolean) => {
      if (online) {
        failureStreak = 0;
        void requestSync(false, true);
      } else {
        patchStatus({ state: "offline", error: syncErrorMessage("network"), errorCode: "network" });
      }
    };
    const onResume = () => {
      if (Date.now() - lastCycleAt >= wakeGapMs()) void requestSync(false, true);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") onResume();
    };
    const unsubscribeNetwork = network.subscribe(onNetwork);
    const unsubscribeResume = network.onResume(onResume);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibility);
    detachWindow = () => {
      unsubscribeNetwork();
      unsubscribeResume();
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibility);
    };
  }

  function resetMemory() {
    known = new Map();
    cursor = 0;
    hasPulled = false;
    cursorVerified = false;
    loaded = false;
    mirrorReady = false;
    refill = "none";
    repairIds = new Set();
    pendingConflicts = [];
  }

  async function enqueueAll(changes: readonly LocalChange[]) {
    const queued = changes.map((change) => {
      const parsed = localChangeSchema.safeParse(change);
      if (!parsed.success) throw new SyncError("invalid_item");
      lastOrder = Math.max(Date.now(), lastOrder + 1);
      return {
        change: {
          ...parsed.data,
          envelope: parsed.data.envelope,
          clientUpdatedAt: parsed.data.clientUpdatedAt ?? now().toISOString(),
          ...(parsed.data.touch ? { touch: true } : {}),
        },
        baseRevision: known.get(parsed.data.id)?.revision ?? 0,
        order: lastOrder,
      };
    });
    await localDb.enqueueAll(queued);
    await refreshCounts();
    scheduleSoon();
  }

  return {
    get status() {
      return status;
    },

    get offlineEnabled() {
      return offline;
    },

    start() {
      if (started) return;
      started = true;
      stopped = false;
      attachWindow();
      intervalTimer = setInterval(onInterval, intervalMs);
      subscribeRealtime();
      void requestSync(false);
    },

    stop() {
      started = false;
      stopped = true;
      if (intervalTimer) clearInterval(intervalTimer);
      if (soonTimer) clearTimeout(soonTimer);
      intervalTimer = null;
      soonTimer = null;
      clearRetry();
      detachWindow?.();
      detachWindow = null;
      unsubscribeRealtime();
      return exclusive(async () => {
        resetMemory();
        localDb.close();
        uploads.close();
        patchStatus({ state: "idle" });
      });
    },

    loadLocal() {
      return exclusive(async () => {
        await ensureLoaded();
        const { entries } = await localDb.readOutbox();
        await refreshCounts();
        return overlayOutbox(known, entries);
      });
    },

    enqueue: (change) => enqueueAll([change]),

    enqueueAll,

    async enqueueUpload(upload) {
      if (!offline || stopped) return false;
      await uploads.put(upload);
      await refreshCounts();
      scheduleSoon();
      return true;
    },

    async removeUpload(id) {
      if (stopped || activeUpload === id) return false;
      const removed = await uploads.delete(id);
      rejectedUploads.delete(id);
      if (removed) await refreshCounts();
      return removed;
    },

    syncNow() {
      return requestSync(true);
    },

    subscribe(listener) {
      statusListeners.add(listener);
      return () => {
        statusListeners.delete(listener);
      };
    },

    onRemoteChanges(listener) {
      changeListeners.add(listener);
      return () => {
        changeListeners.delete(listener);
      };
    },

    onSecurityReset(listener) {
      resetListeners.add(listener);
      return () => {
        resetListeners.delete(listener);
      };
    },

    discardFailedChanges() {
      return exclusive(() =>
        withCrossTabLock(async () => {
          await ensureLoaded();
          const removed = await localDb.discardFailedOutbox();
          if (removed.length) {
            const at = now().toISOString();
            const rows = removed.map(
              (entry): RemoteRow =>
                known.get(entry.id) ?? {
                  id: entry.id,
                  collection: entry.collection,
                  envelope: null,
                  deleted: true,
                  revision: 1,
                  key_version: 1,
                  client_updated_at: null,
                  updated_at: at,
                  seq: 0,
                },
            );
            emit({ source: "discard", rows, conflicts: [] });
          }
          const counts = await refreshCounts();
          if (counts.failed === 0 && status.state === "error" && !isSessionEndedCode(status.errorCode)) {
            patchStatus({ state: "idle", error: undefined, errorCode: undefined });
          }
          return removed.length;
        }),
      );
    },

    async cachedAttachmentIds() {
      if (stopped) return new Set<string>();
      return localDb.attachmentIds();
    },

    async setOfflineEnabled(enabled) {
      if (options.persistOfflineFlag !== false && readOfflineFlag() !== enabled) writeOfflineFlag(enabled);
      if (enabled === offline) return;
      if (stopped) {
        offline = enabled;
        mirrorReady = false;
        return;
      }
      if (enabled) {
        await exclusive(async () => {
          offline = true;
          if (loaded && !mirrorReady) await loadMirror();
          patchStatus({});
        });
        unsubscribeRealtime();
        if (isOnline()) await requestSync(false, false, true);
        return;
      }
      offline = false;
      if (started) subscribeRealtime();
      if (!persistMirror) mirrorReady = false;
      await exclusive(() =>
        withCrossTabLock(async () => {
          if (isOnline()) {
            try {
              await ensureLoaded();
              await pushPhase();
            } catch (error) {
              log.warn("Could not flush pending changes before disabling offline mode", {
                code: classifySyncError(error).code,
              });
            }
          }
          if (persistMirror) {
            await localDb.clearOfflineExtras();
          } else {
            await localDb.clearMirror();
            mirrorReady = false;
          }
          await refreshCounts();
          patchStatus({});
        }),
      );
    },

    clearLocal(clearOptions) {
      const force = clearOptions?.force === true;
      return exclusive(() =>
        withCrossTabLock(async (): Promise<ClearLocalResult> => {
          let counts = await countPending();
          let flushFailed = false;
          if (counts.pending > 0 && isOnline()) {
            try {
              await ensureLoaded();
              await pushPhase();
            } catch {
              flushFailed = true;
            }
            counts = await countPending();
          }
          const remaining = counts.pending + counts.failed;
          if (remaining > 0 && !force) {
            const reason = counts.pending > 0 ? (flushFailed || isOnline() ? "sync-failed" : "offline") : "failed-changes";
            return { cleared: false, pendingChanges: remaining, reason };
          }
          await localDb.destroy();
          await uploads.destroy();
          rejectedUploads.clear();
          resetMemory();
          patchStatus({ pending: 0, failed: 0, lastSyncAt: undefined, error: undefined, errorCode: undefined });
          return { cleared: true, discardedChanges: remaining };
        }),
      );
    },

    cacheAttachment: cacheCiphertext,

    async getCachedAttachment(id, expectedSha256) {
      if (stopped) return null;
      const queuedUpload = await uploads.get(id);
      if (queuedUpload) return queuedUpload.ciphertext;
      const record = await localDb.getAttachment(id);
      if (!record) return null;
      const actual = await sha256Hex(record.data);
      if (actual !== record.sha256 || (expectedSha256 !== undefined && expectedSha256 !== actual)) {
        await localDb.deleteAttachment(id);
        return null;
      }
      return record.data;
    },

    async removeCachedAttachment(id) {
      if (stopped) return;
      await localDb.deleteAttachment(id);
    },

    async cacheKeyring(keyring) {
      if (!offline || stopped) return false;
      await localDb.putKeyring(keyring);
      return true;
    },

    async getCachedKeyring() {
      if (stopped) return null;
      return localDb.getKeyring();
    },

    async pendingAttachmentDeletes() {
      if (stopped) return [];
      return localDb.getPendingAttachmentDeletes();
    },

    async setPendingAttachmentDeletes(ids) {
      if (stopped) return;
      await localDb.setPendingAttachmentDeletes(ids);
    },

    async readQuery(key) {
      if (stopped || !mirroring()) return null;
      return localDb.getQuery(key);
    },

    async writeQuery(key, value) {
      if (stopped || !mirroring()) return;
      await localDb.putQuery(key, value);
    },

    async clearQueries(prefix = "") {
      if (stopped) return;
      await localDb.clearQueries(prefix);
    },
  };
}
