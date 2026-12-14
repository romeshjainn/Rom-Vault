import "fake-indexeddb/auto";
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSyncEngine, type SyncEngine, type SyncEngineOptions } from "@/lib/sync/engine";
import { SyncError } from "@/lib/sync/errors";
import { openLocalDb } from "@/lib/sync/local-db";
import type { RemoteChangeBatch } from "@/lib/sync/types";
import { recentKeyringLoad, shareKeyringLoads, subscribeKeyringChange } from "@/lib/vault/keyring-signal";
import { FakeRemote, makeEnvelope } from "./fake-remote";

const mocks = vi.hoisted(() => ({ failWrites: false }));

vi.mock("@/lib/sync/local-db", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/sync/local-db")>();
  return {
    ...original,
    openLocalDb: (userId: string) => {
      const db = original.openLocalDb(userId);
      return {
        ...db,
        writePage: async (...args: Parameters<typeof db.writePage>) => {
          if (mocks.failWrites) throw new SyncError("local_quota");
          return db.writePage(...args);
        },
      };
    },
  };
});

const engines: SyncEngine[] = [];

function makeEngine(remote: FakeRemote, userId: string, opts: Partial<SyncEngineOptions> = {}) {
  const engine = createSyncEngine({
    userId,
    supabase: remote.client(),
    offlineEnabled: false,
    persistMirror: true,
    persistOfflineFlag: false,
    realtime: false,
    keyringCache: null,
    debounceMs: 5,
    ...opts,
  });
  engines.push(engine);
  return engine;
}

const tick = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));

afterEach(async () => {
  mocks.failWrites = false;
  vi.useRealTimers();
  await Promise.all(engines.splice(0).map((engine) => engine.stop()));
});

describe("encrypted device cache", () => {
  it("serves items after a reload and downloads only what changed", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    for (let i = 0; i < 6; i++) remote.writeFromOtherDevice(`i${i}`, "notes");
    const first = makeEngine(remote, userId);
    await first.syncNow();
    await first.stop();

    remote.writeFromOtherDevice("i2", "notes");
    const received: number[] = [];
    remote.transformSelect = (rows) => {
      received.push(rows.length);
      return rows;
    };
    const second = makeEngine(remote, userId);
    expect(await second.loadLocal()).toHaveLength(6);
    expect(second.status).toMatchObject({ localReady: true, offlineReady: false });
    expect(received).toEqual([]);
    const selects = remote.calls.select;
    await second.syncNow();
    expect(remote.calls.select - selects).toBe(1);
    expect(received).toEqual([2]);
  });

  it("stays usable from the cache when the server can't be reached", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    remote.writeFromOtherDevice("a", "notes");
    const first = makeEngine(remote, userId);
    await first.syncNow();
    await first.stop();
    const second = makeEngine(remote, userId, { isOnline: () => false });
    expect(await second.loadLocal()).toHaveLength(1);
    expect(await second.syncNow()).toMatchObject({ state: "offline", localReady: true });
  });

  it("rebuilds when the server was restored to an older state", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    remote.writeFromOtherDevice("old", "notes");
    remote.writeFromOtherDevice("lost", "notes");
    const first = makeEngine(remote, userId);
    await first.syncNow();
    await first.stop();

    remote.rows.delete("lost");
    const second = makeEngine(remote, userId);
    const batches: RemoteChangeBatch[] = [];
    second.onRemoteChanges((batch) => batches.push(batch));
    await second.loadLocal();
    expect(await second.syncNow()).toMatchObject({ state: "idle" });
    expect((await second.loadLocal()).map((row) => row.id)).toEqual(["old"]);
    expect(batches.flatMap((batch) => batch.rows).find((row) => row.id === "lost")).toMatchObject({ deleted: true });
  });

  it("treats an empty answer from a revoked session as revocation, not as a rebuild", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    remote.writeFromOtherDevice("a", "notes");
    const first = makeEngine(remote, userId);
    await first.syncNow();
    await first.stop();
    const second = makeEngine(remote, userId, { recentKeyring: () => Promise.resolve({ unlockEpoch: 1 }) });
    const resets: string[] = [];
    second.onSecurityReset((reason) => resets.push(reason));
    remote.transformSelect = () => [];
    remote.sessionActive = false;
    expect(await second.syncNow()).toMatchObject({ errorCode: "session_revoked" });
    expect(resets).toEqual(["session_revoked"]);
    const db = openLocalDb(userId);
    expect((await db.readMirror()).rows).toHaveLength(0);
    db.close();
  });

  it("falls back to memory when the device is out of space", async () => {
    const remote = new FakeRemote();
    remote.writeFromOtherDevice("a", "notes");
    mocks.failWrites = true;
    const engine = makeEngine(remote, randomUUID());
    expect(await engine.syncNow()).toMatchObject({ state: "idle", localReady: false });
    expect(await engine.loadLocal()).toHaveLength(1);
  });

  it("turning offline access off keeps the item cache but drops files", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    remote.writeFromOtherDevice("a", "notes");
    const engine = makeEngine(remote, userId, { offlineEnabled: true });
    await engine.syncNow();
    await engine.cacheAttachment("f", new Uint8Array([1, 2, 3]));
    await engine.setOfflineEnabled(false);
    expect(engine.status).toMatchObject({ offlineReady: false, localReady: true });
    expect(await engine.getCachedAttachment("f")).toBeNull();
    const db = openLocalDb(userId);
    expect((await db.readMirror()).rows).toHaveLength(1);
    db.close();
  });

  it("evicts the oldest files beyond the size limit", async () => {
    let at = 0;
    const engine = makeEngine(new FakeRemote(), randomUUID(), { attachmentCacheBytes: 10, now: () => new Date(1_700_000_000_000 + at++ * 1_000) });
    for (const id of ["a", "b", "c"]) expect(await engine.cacheAttachment(id, new Uint8Array(4).fill(1))).toBe(true);
    expect(await engine.cachedAttachmentIds()).toEqual(new Set(["b", "c"]));
    expect(await engine.cacheAttachment("huge", new Uint8Array(11))).toBe(false);
  });
});

describe("request reduction", () => {
  it("doesn't poll while realtime is connected", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    const remote = new FakeRemote();
    const engine = makeEngine(remote, randomUUID(), { realtime: true, intervalMs: 60_000, liveIntervalMs: 600_000 });
    engine.start();
    await tick(60);
    const selects = remote.calls.select;
    vi.advanceTimersByTime(9 * 60_000);
    await tick();
    expect(remote.calls.select).toBe(selects);
    vi.advanceTimersByTime(2 * 60_000);
    await tick();
    expect(remote.calls.select).toBeGreaterThan(selects);
  });

  it("keeps polling every three minutes when realtime is unavailable", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    const remote = new FakeRemote();
    const engine = makeEngine(remote, randomUUID(), { intervalMs: 60_000 });
    engine.start();
    await tick(60);
    const selects = remote.calls.select;
    vi.advanceTimersByTime(2 * 60_000);
    await tick();
    expect(remote.calls.select).toBe(selects);
    vi.advanceTimersByTime(60_000);
    await tick();
    expect(remote.calls.select).toBe(selects + 1);
  });

  it("pauses polling while the page is hidden and syncs on return", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    const page = Object.assign(new EventTarget(), { visibilityState: "visible" as DocumentVisibilityState });
    vi.stubGlobal("document", page);
    vi.stubGlobal("window", new EventTarget());
    try {
      const remote = new FakeRemote();
      const engine = makeEngine(remote, randomUUID(), { intervalMs: 60_000 });
      engine.start();
      await tick(60);
      const selects = remote.calls.select;
      page.visibilityState = "hidden";
      vi.advanceTimersByTime(5 * 60_000);
      await tick();
      expect(remote.calls.select).toBe(selects);
      page.visibilityState = "visible";
      page.dispatchEvent(new Event("visibilitychange"));
      await vi.waitFor(() => expect(remote.calls.select).toBe(selects + 1), { timeout: 3000 });
      await engine.stop();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("still pushes pending changes while the page is hidden", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "hidden" }));
    try {
      let online = false;
      const remote = new FakeRemote();
      const engine = makeEngine(remote, randomUUID(), { intervalMs: 60_000, isOnline: () => online });
      engine.start();
      await engine.enqueue({ id: "draft", collection: "notes", envelope: makeEnvelope() });
      await tick(60);
      expect(engine.status.pending).toBe(1);
      expect(remote.rows.has("draft")).toBe(false);
      online = true;
      vi.advanceTimersByTime(60_000);
      await vi.waitFor(() => expect(remote.rows.has("draft")).toBe(true), { timeout: 3000 });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("ignores the realtime echo of its own change", async () => {
    const remote = new FakeRemote();
    const engine = makeEngine(remote, randomUUID(), { realtime: true });
    engine.start();
    await tick(60);
    await engine.enqueue({ id: "mine", collection: "notes", envelope: makeEnvelope() });
    await vi.waitFor(() => expect(engine.status).toMatchObject({ state: "idle", pending: 0 }), { timeout: 3000 });
    await tick();
    const selects = remote.calls.select;
    const [onItems] = remote.realtimeHandlers as ((payload: unknown) => void)[];
    onItems({ new: { id: "mine", seq: remote.rows.get("mine")!.seq } });
    await tick();
    expect(remote.calls.select).toBe(selects);
    onItems({ new: { id: "mine", seq: remote.seq + 1 } });
    await vi.waitFor(() => expect(remote.calls.select).toBe(selects + 1), { timeout: 3000 });
  });

  it("reuses a keyring check that just ran, but not one older than a change notice", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    const repo = shareKeyringLoads({ load: async (id: string) => (id === userId ? { unlockEpoch: 1 } : null) });
    const engine = makeEngine(remote, userId, { realtime: true, recentKeyring: (since) => recentKeyringLoad(userId, since) });
    await repo.load(userId);
    await engine.syncNow();
    expect(remote.calls.keyring).toBe(0);

    const changed = vi.fn();
    subscribeKeyringChange(userId, changed);
    engine.start();
    await tick(60);
    await tick(10);
    const before = remote.calls.keyring;
    (remote.realtimeHandlers[1] as () => void)();
    expect(changed).toHaveBeenCalledTimes(1);
    await tick(60);
    expect(remote.calls.keyring).toBe(before + 1);
  });
});
