import "fake-indexeddb/auto";
import { randomUUID } from "node:crypto";
import { deleteDB, openDB } from "idb";
import { afterEach, describe, expect, it } from "vitest";
import { createSyncEngine, type SyncEngine, type SyncEngineOptions } from "@/lib/sync/engine";
import { LOCAL_DB_VERSION, localDbName, openLocalDb } from "@/lib/sync/local-db";
import { FakeRemote, makeEnvelope } from "./fake-remote";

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
    backoffBaseMs: 5,
    backoffMaxMs: 20,
    ...opts,
  });
  engines.push(engine);
  return engine;
}

const seen = (engine: SyncEngine) => {
  const ids: string[] = [];
  engine.onRemoteChanges((batch) => ids.push(...batch.rows.map((row) => row.id)));
  return ids;
};

async function localIds(engine: SyncEngine) {
  return (await engine.loadLocal()).map((row) => row.id).sort();
}

async function editRaw(userId: string, run: (db: Awaited<ReturnType<typeof openDB>>) => Promise<unknown>) {
  const db = await openDB(localDbName(userId), LOCAL_DB_VERSION);
  await run(db);
  db.close();
}

const hideDebts = (rows: unknown[]) =>
  rows.map((row) => ((row as { collection: string }).collection === "debts" ? { ...(row as object), collection: "not-known-yet" } : row));

/** Leaves the device as a build without "debts" would: those rows skipped, the cursor past them, no coverage record. */
async function runOldBuild(remote: FakeRemote, userId: string, opts: Partial<SyncEngineOptions> = {}) {
  remote.transformSelect = hideDebts;
  const old = makeEngine(remote, userId, opts);
  await old.syncNow();
  await old.stop();
  remote.transformSelect = (rows) => rows;
  await editRaw(userId, (db) => db.delete("items", "~collections"));
}

function seedRemote() {
  const remote = new FakeRemote();
  remote.writeFromOtherDevice("note-1", "notes");
  remote.writeFromOtherDevice("debt-1", "debts");
  remote.writeFromOtherDevice("note-2", "notes");
  remote.writeFromOtherDevice("debt-2", "debts");
  remote.writeFromOtherDevice("note-3", "notes");
  return remote;
}

const ALL = ["debt-1", "debt-2", "note-1", "note-2", "note-3"];
const NOTES = ["note-1", "note-2", "note-3"];

afterEach(async () => {
  await Promise.all(engines.splice(0).map((engine) => engine.stop()));
});

describe("updating from a build that skipped a collection", () => {
  it("updates while offline, keeps pending edits, then downloads the skipped rows exactly once", async () => {
    const remote = seedRemote();
    const userId = randomUUID();
    await runOldBuild(remote, userId);

    let online = false;
    const first = makeEngine(remote, userId, { isOnline: () => online });
    expect(await localIds(first)).toEqual(NOTES);
    const edit = makeEnvelope("edit");
    const added = makeEnvelope("added");
    await first.enqueue({ id: "note-1", collection: "notes", envelope: edit });
    await first.enqueue({ id: "debt-3", collection: "debts", envelope: added });
    expect(await first.syncNow()).toMatchObject({ state: "offline", pending: 2 });
    await first.stop();

    const second = makeEngine(remote, userId, { isOnline: () => online });
    expect(await localIds(second)).toEqual(["debt-3", ...NOTES]);
    online = true;
    const pulled = seen(second);
    expect(await second.syncNow()).toMatchObject({ state: "idle", pending: 0, failed: 0 });
    expect(pulled.sort()).toEqual(["debt-1", "debt-2"]);
    expect(remote.rows.get("note-1")).toMatchObject({ envelope: edit, revision: 2 });
    expect(remote.rows.get("debt-3")).toMatchObject({ envelope: added, revision: 1 });
    await second.stop();

    const third = makeEngine(remote, userId);
    expect(await localIds(third)).toEqual([...ALL, "debt-3"].sort());
    const sizes: number[] = [];
    remote.transformSelect = (rows) => {
      sizes.push(rows.length);
      return rows;
    };
    await third.syncNow();
    expect(sizes).toEqual([1]);
  });

  it("refills on its own in offline mode, survives an interruption, then stops pulling", async () => {
    const remote = seedRemote();
    const userId = randomUUID();
    const opts = { offlineEnabled: true, persistMirror: false, pageSize: 2 };
    await runOldBuild(remote, userId, opts);

    let online = true;
    const first = makeEngine(remote, userId, { ...opts, isOnline: () => online });
    await first.loadLocal();
    // The check that the server wasn't rewound and the first page succeed; the second page fails.
    remote.failNext("select", 1, { kind: "throw" }, 2);
    expect((await first.syncNow()).state).toBe("offline");
    online = false;
    await first.stop();

    const second = makeEngine(remote, userId, opts);
    expect(await localIds(second)).toEqual(expect.arrayContaining(NOTES));
    second.start();
    await expect.poll(() => second.status.state === "idle" && second.status.lastSyncAt !== undefined).toBe(true);
    await expect.poll(() => localIds(second)).toEqual(ALL);
    await second.stop();

    const selects = remote.calls.select;
    const third = makeEngine(remote, userId, { ...opts, intervalMs: 5 });
    third.start();
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(await localIds(third)).toEqual(ALL);
    expect(remote.calls.select).toBe(selects);
  });

  it("notices an older build that ran again after a rollback, even when the cursor didn't move", async () => {
    const remote = seedRemote();
    const userId = randomUUID();
    const first = makeEngine(remote, userId);
    await first.syncNow();
    expect(await localIds(first)).toEqual(ALL);
    await first.stop();

    await editRaw(userId, async (db) => {
      for (const id of ["~collections", "debt-1", "debt-2"]) await db.delete("items", id);
    });
    const second = makeEngine(remote, userId);
    expect(await localIds(second)).toEqual(NOTES);
    await second.syncNow();
    expect(await localIds(second)).toEqual(ALL);
  });

  it("notices an old tab that was already open and moved the saved cursor", async () => {
    const remote = seedRemote();
    const userId = randomUUID();
    const first = makeEngine(remote, userId);
    await first.syncNow();
    await first.stop();

    remote.writeFromOtherDevice("debt-9", "debts");
    await editRaw(userId, (db) => db.put("meta", remote.seq, "cursor"));
    const second = makeEngine(remote, userId);
    await second.syncNow();
    expect(await localIds(second)).toEqual([...ALL, "debt-9"].sort());
  });

  it("restarts a first download an older build left half done", async () => {
    const remote = seedRemote();
    const userId = randomUUID();
    const db = openLocalDb(userId);
    const notes = [...remote.rows.values()].filter((row) => row.collection === "notes").slice(0, 2);
    await db.writePage("staging", notes, 4);
    db.close();
    await editRaw(userId, (raw) => raw.delete("staging", "~collections"));

    const engine = makeEngine(remote, userId);
    await engine.syncNow();
    expect(await localIds(engine)).toEqual(ALL);
  });

  it("still notices a server that was restored to an older state", async () => {
    const remote = seedRemote();
    const userId = randomUUID();
    await runOldBuild(remote, userId);
    remote.rows.delete("note-3");
    remote.rows.delete("debt-2");
    remote.rows.delete("note-2");
    const engine = makeEngine(remote, userId);
    await engine.syncNow();
    expect(await localIds(engine)).toEqual(["debt-1", "note-1"]);
  });

  it("doesn't repeat the download for an empty vault", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    const first = makeEngine(remote, userId);
    await first.syncNow();
    await first.stop();
    const db = openLocalDb(userId);
    expect(await db.readSyncMeta()).toMatchObject({ ready: true, covered: true, cursor: 0 });
    db.close();
  });
});

describe("a collection this build doesn't know yet", () => {
  it("keeps a pending change from a newer build in the outbox and refuses to clear the device over it", async () => {
    const remote = new FakeRemote();
    const userId = randomUUID();
    const engine = makeEngine(remote, userId);
    await engine.enqueue({ id: "future-1", collection: "notes", envelope: makeEnvelope() });
    await engine.enqueue({ id: "broken-1", collection: "notes", envelope: makeEnvelope() });
    await engine.stop();
    await editRaw(userId, async (db) => {
      const entry = await db.get("outbox", "future-1");
      await db.put("outbox", { ...entry, collection: "not-known-yet" });
      await db.put("outbox", { id: "broken-1", collection: "also-not-known", envelope: "nope" });
    });

    const next = makeEngine(remote, userId);
    expect(await next.loadLocal()).toEqual([]);
    expect(await next.syncNow()).toMatchObject({ state: "idle", pending: 1, failed: 0 });
    expect(remote.calls.rpc).toBe(0);
    expect(await next.clearLocal()).toMatchObject({ cleared: false, pendingChanges: 1 });
    await next.stop();
    await editRaw(userId, async (db) => {
      expect(await db.getAllKeys("outbox")).toEqual(["future-1"]);
    });
  });
});

describe("opening the local database", () => {
  it("doesn't block a later version upgrade or a delete from another tab, and fails cleanly afterwards", async () => {
    const userId = randomUUID();
    const tab = openLocalDb(userId);
    await tab.setLastSyncAt("2026-12-14T10:00:00.000Z");
    let blocked = false;
    const upgraded = await openDB(localDbName(userId), LOCAL_DB_VERSION + 1, { blocked: () => void (blocked = true) });
    expect(blocked).toBe(false);
    expect(await upgraded.get("meta", "lastSyncAt")).toBe("2026-12-14T10:00:00.000Z");
    await expect(tab.readSyncMeta()).rejects.toMatchObject({ code: "local_storage" });
    upgraded.close();
    await deleteDB(localDbName(userId));
    expect(await tab.readSyncMeta()).toMatchObject({ ready: false, cursor: 0 });
    tab.close();
  });
});
