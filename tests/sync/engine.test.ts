import "fake-indexeddb/auto";
import { randomUUID } from "node:crypto";
import { openDB } from "idb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSyncEngine, type SyncEngine, type SyncEngineOptions } from "@/lib/sync/engine";
import { localDbName, openLocalDb } from "@/lib/sync/local-db";
import type { RemoteChangeBatch } from "@/lib/sync/types";
import { FakeRemote, isoAt, makeEnvelope } from "./fake-remote";

const engines: SyncEngine[] = [];

function makeEngine(remote: FakeRemote, userId: string, opts: Partial<SyncEngineOptions> = {}) {
  const engine = createSyncEngine({
    userId,
    supabase: remote.client(),
    offlineEnabled: false,
    persistOfflineFlag: false,
    realtime: false,
    backoffBaseMs: 5,
    backoffMaxMs: 20,
    debounceMs: 5,
    ...opts,
  });
  engines.push(engine);
  return engine;
}

function collect(engine: SyncEngine) {
  const batches: RemoteChangeBatch[] = [];
  engine.onRemoteChanges((batch) => batches.push(batch));
  return batches;
}

afterEach(async () => {
  await Promise.all(engines.splice(0).map((engine) => engine.stop()));
});

describe("push and pull", () => {
  it("syncs create, update and delete to another device via tombstones", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    const a = makeEngine(remote, userId);
    const b = makeEngine(remote, `${userId.slice(0, 30)}b`);
    const bBatches = collect(b);

    const env1 = makeEnvelope();
    await a.enqueue({ id: "item-1", collection: "credentials", envelope: env1 });
    expect(a.status.pending).toBe(1);
    const status = await a.syncNow();
    expect(status).toMatchObject({ state: "idle", pending: 0, failed: 0 });
    expect(remote.rows.get("item-1")).toMatchObject({ revision: 1, envelope: env1 });

    await b.syncNow();
    expect(bBatches.flatMap((x) => x.rows).map((r) => r.id)).toEqual(["item-1"]);

    const env2 = makeEnvelope();
    await a.enqueue({ id: "item-1", collection: "credentials", envelope: env2 });
    await a.syncNow();
    expect(remote.rows.get("item-1")).toMatchObject({ revision: 2, envelope: env2 });
    expect(remote.revisions).toHaveLength(1);

    await a.enqueue({ id: "item-1", collection: "credentials", envelope: null, deleted: true });
    await a.syncNow();
    expect(remote.rows.get("item-1")).toMatchObject({ revision: 3, envelope: null, deleted: true });

    bBatches.length = 0;
    await b.syncNow();
    const rows = bBatches.flatMap((x) => x.rows);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: "item-1", deleted: true, envelope: null, revision: 3 });
  });

  it("does not re-emit rows the device pushed itself", async () => {
    const remote = new FakeRemote();
    const a = makeEngine(remote, randomUUID());
    const batches = collect(a);
    await a.enqueue({ id: "x", collection: "notes", envelope: makeEnvelope() });
    await a.syncNow();
    await a.syncNow();
    expect(batches.flatMap((b) => b.rows)).toHaveLength(0);
  });

  it("rejects invalid changes before they reach the outbox", async () => {
    const remote = new FakeRemote();
    const a = makeEngine(remote, randomUUID());
    await expect(
      a.enqueue({ id: "", collection: "notes", envelope: makeEnvelope() }),
    ).rejects.toMatchObject({ code: "invalid_item" });
    await expect(
      a.enqueue({ id: "x", collection: "notes", envelope: null }),
    ).rejects.toMatchObject({ code: "invalid_item" });
    await expect(
      a.enqueue({ id: "x", collection: "bogus" as "notes", envelope: makeEnvelope() }),
    ).rejects.toMatchObject({ code: "invalid_item" });
    expect(a.status.pending).toBe(0);
  });
});

describe("offline queue", () => {
  it("persists queued edits across reloads and pushes them on reconnect", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    let online = false;
    const first = makeEngine(remote, userId, { isOnline: () => online });
    const env = makeEnvelope();
    await first.enqueue({ id: "doc", collection: "documents", envelope: env, clientUpdatedAt: isoAt(1) });
    const status = await first.syncNow();
    expect(status).toMatchObject({ state: "offline", pending: 1, errorCode: "network" });
    expect(remote.calls.rpc).toBe(0);
    await first.stop();

    const reloaded = makeEngine(remote, userId, { isOnline: () => online });
    const local = await reloaded.loadLocal();
    expect(local).toHaveLength(1);
    expect(local[0]).toMatchObject({ id: "doc", envelope: env, pending: true, revision: 0 });
    expect(reloaded.status.pending).toBe(1);

    online = true;
    expect(await reloaded.syncNow()).toMatchObject({ state: "idle", pending: 0 });
    expect(remote.rows.get("doc")).toMatchObject({ envelope: env, client_updated_at: isoAt(1) });
  });

  it("coalesces repeated edits into one write keeping the original base revision", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    let online = true;
    const a = makeEngine(remote, userId, { isOnline: () => online });
    await a.enqueue({ id: "c", collection: "contacts", envelope: makeEnvelope() });
    await a.syncNow();
    expect(remote.rows.get("c")?.revision).toBe(1);

    online = false;
    const latest = makeEnvelope("latest");
    await a.enqueue({ id: "c", collection: "contacts", envelope: makeEnvelope(), clientUpdatedAt: isoAt(1) });
    await a.enqueue({ id: "c", collection: "contacts", envelope: makeEnvelope(), clientUpdatedAt: isoAt(2) });
    await a.enqueue({ id: "c", collection: "contacts", envelope: latest, clientUpdatedAt: isoAt(3) });
    expect(a.status.pending).toBe(1);

    const { entries } = await openLocalDb(userId).readOutbox();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ baseRevision: 1, envelope: latest, version: 3 });

    online = true;
    const before = remote.calls.rpc;
    await a.syncNow();
    expect(remote.calls.rpc - before).toBe(1);
    expect(remote.rows.get("c")).toMatchObject({ revision: 2, envelope: latest });
  });

  it("keeps an edit made while the previous write for the same item was in flight", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    const a = makeEngine(remote, userId);
    const later = makeEnvelope("later");
    const client = remote.client();
    const realRpc = client.rpc.bind(client);
    let injected = false;
    (client as { rpc: unknown }).rpc = async (...args: Parameters<typeof realRpc>) => {
      const result = await realRpc(...args);
      if (!injected) {
        injected = true;
        await a.enqueue({ id: "r", collection: "notes", envelope: later, clientUpdatedAt: isoAt(5) });
      }
      return result;
    };
    const engine = makeEngine(remote, userId, { supabase: client });
    await a.enqueue({ id: "r", collection: "notes", envelope: makeEnvelope(), clientUpdatedAt: isoAt(4) });
    await engine.syncNow();
    expect(remote.rows.get("r")).toMatchObject({ revision: 2, envelope: later });
    expect(engine.status.pending).toBe(0);
  });
});

describe("retries and failures", () => {
  it("retries with backoff after network failures", async () => {
    const remote = new FakeRemote();
    const a = makeEngine(remote, randomUUID(), { intervalMs: 60_000 });
    const states: string[] = [];
    a.subscribe((s) => states.push(s.state));
    remote.failNext("rpc", 2);
    await a.enqueue({ id: "n", collection: "notes", envelope: makeEnvelope() });
    a.start();
    await vi.waitFor(() => expect(remote.rows.has("n")).toBe(true), { timeout: 2_000 });
    await vi.waitFor(() => expect(a.status).toMatchObject({ state: "idle", pending: 0 }));
    expect(remote.calls.rpc).toBe(3);
    expect(states).toContain("offline");
  });

  it("treats a lost response as success on retry (idempotent client ids)", async () => {
    const remote = new FakeRemote();
    const a = makeEngine(remote, randomUUID());
    const batches = collect(a);
    remote.failNext("rpc", 1, { kind: "lose-response" });
    const env = makeEnvelope();
    await a.enqueue({ id: "lost", collection: "notes", envelope: env });
    expect(await a.syncNow()).toMatchObject({ state: "offline", pending: 1 });
    expect(remote.rows.get("lost")?.revision).toBe(1);
    expect(await a.syncNow()).toMatchObject({ state: "idle", pending: 0 });
    expect(remote.rows.get("lost")).toMatchObject({ revision: 1, envelope: env });
    expect(batches.flatMap((b) => b.conflicts)).toHaveLength(0);
  });

  it("isolates permanent failures and keeps syncing the rest", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    remote.writeFromOtherDevice("clash", "notes");
    const a = makeEngine(remote, userId);
    await a.enqueue({ id: "clash", collection: "credentials", envelope: makeEnvelope() });
    await a.enqueue({ id: "fine", collection: "notes", envelope: makeEnvelope() });
    const status = await a.syncNow();
    expect(status).toMatchObject({ state: "error", pending: 0, failed: 1, errorCode: "collection_mismatch" });
    expect(remote.rows.has("fine")).toBe(true);

    const rpcBefore = remote.calls.rpc;
    await a.syncNow();
    expect(remote.calls.rpc - rpcBefore).toBe(1);
  });

  it("reports auth errors without dropping pending changes", async () => {
    const remote = new FakeRemote();
    const a = makeEngine(remote, randomUUID());
    remote.failNext("rpc", 1, { kind: "error", error: { message: "JWT expired", code: "PGRST303" }, status: 401 });
    await a.enqueue({ id: "j", collection: "notes", envelope: makeEnvelope() });
    expect(await a.syncNow()).toMatchObject({ state: "error", errorCode: "auth", pending: 1 });
    expect(await a.syncNow()).toMatchObject({ state: "idle", pending: 0 });
  });

  it("recreates an item the server no longer has", async () => {
    const remote = new FakeRemote();
    const a = makeEngine(remote, randomUUID());
    await a.enqueue({ id: "gone", collection: "notes", envelope: makeEnvelope() });
    await a.syncNow();
    remote.rows.clear();
    const env = makeEnvelope();
    await a.enqueue({ id: "gone", collection: "notes", envelope: env });
    expect(await a.syncNow()).toMatchObject({ state: "idle", pending: 0 });
    expect(remote.rows.get("gone")).toMatchObject({ revision: 1, envelope: env });
  });
});

describe("conflicts", () => {
  async function setup() {
    const remote = new FakeRemote();
    const a = makeEngine(remote, randomUUID());
    await a.enqueue({ id: "k", collection: "notes", envelope: makeEnvelope(), clientUpdatedAt: isoAt(0) });
    await a.syncNow();
    const batches = collect(a);
    return { remote, a, batches };
  }

  it("local wins when its client_updated_at is newer; server keeps the loser in revisions", async () => {
    const { remote, a, batches } = await setup();
    const remoteEnv = makeEnvelope("remote");
    remote.writeFromOtherDevice("k", "notes", { envelope: remoteEnv, clientUpdatedAt: isoAt(5) });
    const localEnv = makeEnvelope("local");
    await a.enqueue({ id: "k", collection: "notes", envelope: localEnv, clientUpdatedAt: isoAt(10) });
    expect(await a.syncNow()).toMatchObject({ state: "idle", pending: 0 });
    expect(remote.rows.get("k")).toMatchObject({ revision: 3, envelope: localEnv });
    expect(remote.revisions.map((r) => r.envelope)).toContainEqual(remoteEnv);
    const conflicts = batches.flatMap((b) => b.conflicts);
    expect(conflicts).toEqual([
      expect.objectContaining({ id: "k", winner: "local", serverRevision: 2 }),
    ]);
    expect(batches.flatMap((b) => b.rows)).toHaveLength(0);
  });

  it("server wins when it is newer and the server row is surfaced to listeners", async () => {
    const { remote, a, batches } = await setup();
    const localEnv = makeEnvelope("local");
    await a.enqueue({ id: "k", collection: "notes", envelope: localEnv, clientUpdatedAt: isoAt(5) });
    const remoteEnv = makeEnvelope("remote");
    remote.writeFromOtherDevice("k", "notes", { envelope: remoteEnv, clientUpdatedAt: isoAt(10) });
    expect(await a.syncNow()).toMatchObject({ state: "idle", pending: 0 });
    expect(remote.rows.get("k")).toMatchObject({ revision: 4, envelope: remoteEnv, client_updated_at: isoAt(10) });
    expect(remote.revisions.map((r) => r.envelope)).toContainEqual(localEnv);
    const conflictBatch = batches.find((b) => b.source === "conflict");
    expect(conflictBatch?.conflicts).toEqual([expect.objectContaining({ id: "k", winner: "server", preserved: true })]);
    expect(conflictBatch?.rows).toEqual([expect.objectContaining({ id: "k", envelope: remoteEnv, revision: 4 })]);
    const local = await a.loadLocal();
    expect(local.find((r) => r.id === "k")).toMatchObject({ envelope: remoteEnv });
    expect(local.find((r) => r.id === "k")?.pending).toBeUndefined();
  });

  it("ties go to the server", async () => {
    const { remote, a, batches } = await setup();
    const remoteEnv = makeEnvelope("remote");
    await a.enqueue({ id: "k", collection: "notes", envelope: makeEnvelope(), clientUpdatedAt: isoAt(7) });
    remote.writeFromOtherDevice("k", "notes", { envelope: remoteEnv, clientUpdatedAt: isoAt(7) });
    await a.syncNow();
    expect(remote.rows.get("k")?.envelope).toEqual(remoteEnv);
    expect(batches.flatMap((b) => b.conflicts)[0]?.winner).toBe("server");
  });

  it("a remote delete beats an older local edit and arrives as a tombstone", async () => {
    const { remote, a, batches } = await setup();
    await a.enqueue({ id: "k", collection: "notes", envelope: makeEnvelope(), clientUpdatedAt: isoAt(3) });
    remote.writeFromOtherDevice("k", "notes", { deleted: true, clientUpdatedAt: isoAt(9) });
    await a.syncNow();
    expect(remote.rows.get("k")).toMatchObject({ deleted: true, envelope: null });
    expect(batches.flatMap((b) => b.rows)).toEqual([expect.objectContaining({ id: "k", deleted: true })]);
  });

  it("does not let a pull overwrite an item with a pending local edit", async () => {
    const { remote, a, batches } = await setup();
    remote.failNext("rpc", 1, {
      kind: "error",
      error: { message: "VAULT_ENVELOPE_REQUIRED", code: "22023" },
      status: 400,
    });
    await a.enqueue({ id: "k", collection: "notes", envelope: makeEnvelope(), clientUpdatedAt: isoAt(20) });
    remote.writeFromOtherDevice("k", "notes", { clientUpdatedAt: isoAt(10) });
    expect(await a.syncNow()).toMatchObject({ state: "error", errorCode: "invalid_item", failed: 1 });
    expect(batches.flatMap((b) => b.rows)).toHaveLength(0);
    expect((await a.loadLocal()).find((r) => r.id === "k")).toMatchObject({ pending: true });
    expect(await a.syncNow()).toMatchObject({ state: "idle", pending: 0 });
    expect(remote.rows.get("k")?.client_updated_at).toBe(isoAt(20));
  });
});

describe("offline mirror", () => {
  it("initializes atomically and resumes an interrupted full pull from its cursor", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    for (let i = 0; i < 5; i++) remote.writeFromOtherDevice(`i${i}`, "notes");
    const a = makeEngine(remote, userId, { offlineEnabled: true, pageSize: 2 });
    remote.failNext("select", 1, { kind: "throw" }, 1);
    expect(await a.syncNow()).toMatchObject({ state: "offline", offlineReady: false });

    const db = openLocalDb(userId);
    expect(await db.readSyncMeta()).toMatchObject({ ready: false, stagingCursor: 2 });
    expect((await db.readMirror()).rows).toHaveLength(0);
    db.close();
    await a.stop();

    const reloaded = makeEngine(remote, userId, { offlineEnabled: true, pageSize: 2 });
    const batches = collect(reloaded);
    expect(await reloaded.loadLocal()).toHaveLength(0);
    const selectsBefore = remote.calls.select;
    expect(await reloaded.syncNow()).toMatchObject({ state: "idle", offlineReady: true });
    expect(remote.calls.select - selectsBefore).toBe(3);
    const meta = await openLocalDb(userId).readSyncMeta();
    expect(meta).toMatchObject({ ready: true, cursor: 5 });
    expect((await openLocalDb(userId).readMirror()).rows.map((r) => r.id).sort()).toEqual(["i0", "i1", "i2", "i3", "i4"]);
    expect(new Set(batches.flatMap((b) => b.rows).map((r) => r.id)).size).toBe(5);
  });

  it("resumes an interrupted incremental pull and loads the mirror offline", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    const a = makeEngine(remote, userId, { offlineEnabled: true, pageSize: 2 });
    await a.syncNow();
    for (let i = 0; i < 5; i++) remote.writeFromOtherDevice(`p${i}`, "notes");
    remote.failNext("select", 1, { kind: "throw" }, 1);
    await a.syncNow();
    expect((await openLocalDb(userId).readSyncMeta()).cursor).toBe(2);
    await a.syncNow();
    expect((await openLocalDb(userId).readSyncMeta()).cursor).toBe(5);
    await a.stop();

    const offlineReload = makeEngine(remote, userId, { offlineEnabled: true, isOnline: () => false });
    const rows = await offlineReload.loadLocal();
    expect(rows.map((r) => r.id).sort()).toEqual(["p0", "p1", "p2", "p3", "p4"]);
    expect(rows.every((r) => r.pending === undefined)).toBe(true);
  });

  it("drops corrupt mirror rows and re-pulls them", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    remote.writeFromOtherDevice("good", "notes");
    remote.writeFromOtherDevice("bad", "notes");
    const a = makeEngine(remote, userId, { offlineEnabled: true });
    await a.syncNow();
    await a.stop();

    const raw = await openDB(localDbName(userId));
    await raw.put("items", { id: "bad", collection: "notes", envelope: { v: 9 }, revision: "x" });
    raw.close();

    const reloaded = makeEngine(remote, userId, { offlineEnabled: true });
    const batches = collect(reloaded);
    const local = await reloaded.loadLocal();
    expect(local.map((r) => r.id)).toEqual(["good"]);
    expect((await openLocalDb(userId).readSyncMeta()).repairIds).toEqual(["bad"]);

    await reloaded.syncNow();
    const repaired = batches.find((b) => b.source === "repair");
    expect(repaired?.rows).toEqual([expect.objectContaining({ id: "bad", revision: 1 })]);
    const mirror = await openLocalDb(userId).readMirror();
    expect(mirror.corruptIds).toEqual([]);
    expect(mirror.rows.map((r) => r.id).sort()).toEqual(["bad", "good"]);
    expect((await openLocalDb(userId).readSyncMeta()).repairIds).toEqual([]);
  });

  it("drops unreadable outbox entries and rebuilds from corrupt metadata", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    remote.writeFromOtherDevice("m", "notes");
    const a = makeEngine(remote, userId, { offlineEnabled: true });
    await a.syncNow();
    await a.stop();

    const raw = await openDB(localDbName(userId));
    await raw.put("outbox", { id: "broken", deleted: "nope" });
    await raw.put("meta", "not-a-number", "cursor");
    raw.close();

    const reloaded = makeEngine(remote, userId, { offlineEnabled: true });
    expect(await reloaded.loadLocal()).toEqual([]);
    expect(reloaded.status.pending).toBe(0);
    expect(await reloaded.syncNow()).toMatchObject({ state: "idle", offlineReady: true });
    expect((await reloaded.loadLocal()).map((r) => r.id)).toEqual(["m"]);
  });

  it("skips malformed server rows without stalling the cursor", async () => {
    const remote = new FakeRemote();
    remote.writeFromOtherDevice("ok", "notes");
    remote.writeFromOtherDevice("evil", "notes");
    remote.transformSelect = (rows) =>
      rows.map((row) => ((row as { id: string }).id === "evil" ? { ...(row as object), envelope: "<script>" } : row));
    const a = makeEngine(remote, randomUUID());
    const batches = collect(a);
    expect(await a.syncNow()).toMatchObject({ state: "idle" });
    expect(batches.flatMap((b) => b.rows).map((r) => r.id)).toEqual(["ok"]);
    const before = remote.calls.select;
    await a.syncNow();
    expect(remote.calls.select - before).toBe(1);
  });

  it("enables and disables offline mode, keeping the outbox", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    remote.writeFromOtherDevice("e1", "notes");
    let online = true;
    const a = makeEngine(remote, userId, { isOnline: () => online });
    await a.syncNow();
    expect(a.status.offlineReady).toBe(false);
    expect((await openLocalDb(userId).readMirror()).rows).toHaveLength(0);

    await a.setOfflineEnabled(true);
    expect(a.offlineEnabled).toBe(true);
    expect(a.status.offlineReady).toBe(true);
    expect((await openLocalDb(userId).readMirror()).rows.map((r) => r.id)).toEqual(["e1"]);
    await a.cacheAttachment("att", new Uint8Array([1, 2, 3]));

    online = false;
    await a.enqueue({ id: "queued", collection: "notes", envelope: makeEnvelope() });
    await a.setOfflineEnabled(false);
    const db = openLocalDb(userId);
    expect((await db.readMirror()).rows).toHaveLength(0);
    expect(await db.getAttachment("att")).toBeNull();
    expect(await db.readSyncMeta()).toMatchObject({ ready: false, cursor: 0 });
    expect((await db.readOutbox()).entries.map((e) => e.id)).toEqual(["queued"]);
    expect(a.status).toMatchObject({ offlineReady: false, pending: 1 });
  });
});

describe("clearLocal", () => {
  it("refuses to drop pending changes while offline unless forced", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    const a = makeEngine(remote, userId, { isOnline: () => false, offlineEnabled: true });
    await a.enqueue({ id: "p", collection: "notes", envelope: makeEnvelope() });
    expect(await a.clearLocal()).toEqual({ cleared: false, pendingChanges: 1, reason: "offline" });
    expect(a.status.pending).toBe(1);
    expect(await a.clearLocal({ force: true })).toEqual({ cleared: true, discardedChanges: 1 });
    expect(a.status.pending).toBe(0);
    expect((await openLocalDb(userId).readOutbox()).entries).toHaveLength(0);
  });

  it("flushes the outbox first when online", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    const a = makeEngine(remote, userId, { offlineEnabled: true });
    await a.syncNow();
    await a.enqueue({ id: "f", collection: "notes", envelope: makeEnvelope() });
    expect(await a.clearLocal()).toEqual({ cleared: true, discardedChanges: 0 });
    expect(remote.rows.has("f")).toBe(true);
    const db = openLocalDb(userId);
    expect(await db.readSyncMeta()).toMatchObject({ ready: false });
    expect((await db.readMirror()).rows).toHaveLength(0);
  });

  it("reports a failed flush", async () => {
    const remote = new FakeRemote();
    const a = makeEngine(remote, randomUUID());
    remote.failNext("rpc", 1);
    await a.enqueue({ id: "f", collection: "notes", envelope: makeEnvelope() });
    expect(await a.clearLocal()).toEqual({ cleared: false, pendingChanges: 1, reason: "sync-failed" });
  });

  it("reports permanently failed changes", async () => {
    const remote = new FakeRemote();
    remote.writeFromOtherDevice("c", "notes");
    const a = makeEngine(remote, randomUUID());
    await a.enqueue({ id: "c", collection: "contacts", envelope: makeEnvelope() });
    await a.syncNow();
    expect(await a.clearLocal()).toEqual({ cleared: false, pendingChanges: 1, reason: "failed-changes" });
  });
});

describe("triggers and caches", () => {
  it("pulls when a realtime change arrives and unsubscribes on stop", async () => {
    const remote = new FakeRemote();
    const a = makeEngine(remote, randomUUID(), { realtime: true });
    const batches = collect(a);
    a.start();
    await vi.waitFor(() => expect(a.status.lastSyncAt).toBeDefined());
    remote.writeFromOtherDevice("rt", "notes");
    remote.emitRealtime();
    await vi.waitFor(() => expect(batches.flatMap((b) => b.rows).map((r) => r.id)).toEqual(["rt"]));
    await a.stop();
    expect(remote.removedChannels).toBe(1);
  });

  it("survives a client without realtime support", async () => {
    const remote = new FakeRemote();
    const client = remote.client();
    (client as { channel: unknown }).channel = () => {
      throw new Error("no realtime");
    };
    const a = makeEngine(remote, randomUUID(), { supabase: client, realtime: true });
    a.start();
    await vi.waitFor(() => expect(a.status.state).toBe("idle"));
  });

  it("caches encrypted attachment blobs only in offline mode and verifies integrity", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    const online = makeEngine(remote, userId);
    expect(await online.cacheAttachment("a1", new Uint8Array([1]))).toBe(false);

    const a = makeEngine(remote, userId, { offlineEnabled: true });
    const data = new Uint8Array([9, 8, 7, 6]);
    expect(await a.cacheAttachment("a1", data)).toBe(true);
    expect(await a.getCachedAttachment("a1")).toEqual(data);
    expect(await a.getCachedAttachment("a1", "0".repeat(64))).toBeNull();
    expect(await a.getCachedAttachment("a1")).toBeNull();

    await a.cacheAttachment("a2", data);
    const raw = await openDB(localDbName(userId));
    const record = (await raw.get("attachments", "a2")) as { data: Uint8Array };
    record.data[0] = 0;
    await raw.put("attachments", record);
    raw.close();
    expect(await a.getCachedAttachment("a2")).toBeNull();
  });

  it("caches the keyring only in offline mode and rejects corrupt entries", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    const keyring = {
      kdf: { alg: "argon2id" as const, v: 19 as const, memoryKiB: 65536, iterations: 3, parallelism: 1, salt: "c2FsdHNhbHRzYWx0c2FsdA" },
      wrapped_key: makeEnvelope(),
      wrapped_key_recovery: null,
      key_version: 1,
      updated_at: isoAt(0),
    };
    expect(await makeEngine(remote, userId).cacheKeyring(keyring)).toBe(false);
    const a = makeEngine(remote, userId, { offlineEnabled: true });
    expect(await a.cacheKeyring(keyring)).toBe(true);
    expect(await a.getCachedKeyring()).toEqual(keyring);
    const raw = await openDB(localDbName(userId));
    await raw.put("meta", { ...keyring, wrapped_key: "tampered" }, "keyring");
    raw.close();
    expect(await a.getCachedKeyring()).toBeNull();
  });
});

describe("offline mode syncs on request", () => {
  const totalCalls = (remote: FakeRemote) => remote.calls.rpc + remote.calls.select + remote.calls.keyring + remote.calls.sessionCheck;
  const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

  async function downloaded(remote: FakeRemote, userId: string) {
    const first = makeEngine(remote, userId, { offlineEnabled: true });
    await first.syncNow();
    await first.stop();
  }

  it("starts from the saved copy without any request until Sync now", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    remote.writeFromOtherDevice("old", "notes");
    await downloaded(remote, userId);
    remote.writeFromOtherDevice("new", "notes");

    const engine = makeEngine(remote, userId, { offlineEnabled: true });
    const batches = collect(engine);
    expect((await engine.loadLocal()).map((row) => row.id)).toEqual(["old"]);
    const before = totalCalls(remote);
    engine.start();
    await settle();
    expect(totalCalls(remote)).toBe(before);
    expect(batches.flatMap((b) => b.rows)).toHaveLength(0);

    await engine.syncNow();
    expect(batches.flatMap((b) => b.rows).map((row) => row.id)).toEqual(["new"]);
  });

  it("sends local edits automatically but does not pull", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    await downloaded(remote, userId);
    const engine = makeEngine(remote, userId, { offlineEnabled: true });
    const batches = collect(engine);
    await engine.loadLocal();
    engine.start();
    await settle();
    const lastSyncAt = engine.status.lastSyncAt;
    const selects = remote.calls.select;
    remote.writeFromOtherDevice("theirs", "notes");

    await engine.enqueue({ id: "mine", collection: "notes", envelope: makeEnvelope() });
    await vi.waitFor(() => expect(engine.status).toMatchObject({ state: "idle", pending: 0 }));
    expect(remote.rows.get("mine")).toMatchObject({ revision: 1 });
    expect(remote.calls.select).toBe(selects);
    expect(batches.flatMap((b) => b.rows)).toHaveLength(0);
    expect(engine.status.lastSyncAt).toBe(lastSyncAt);
  });

  it("downloads everything when offline mode is first turned on", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    remote.writeFromOtherDevice("a", "notes");
    const engine = makeEngine(remote, userId);
    await engine.syncNow();
    remote.writeFromOtherDevice("b", "notes");
    const batches = collect(engine);
    await engine.setOfflineEnabled(true);
    expect(engine.status).toMatchObject({ state: "idle", offlineReady: true });
    expect(batches.flatMap((x) => x.rows).map((row) => row.id)).toEqual(["b"]);
  });

  it("listens for realtime changes only while offline mode is off", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    await downloaded(remote, userId);
    const engine = makeEngine(remote, userId, { offlineEnabled: true, realtime: true });
    engine.start();
    await settle();
    expect(remote.realtimeHandlers).toHaveLength(0);
    await engine.setOfflineEnabled(false);
    expect(remote.realtimeHandlers.length).toBeGreaterThan(0);
    await engine.setOfflineEnabled(true);
    expect(remote.removedChannels).toBe(1);
  });
});
