import "fake-indexeddb/auto";
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveConflict } from "@/lib/sync/conflict";
import { overlayOutbox } from "@/lib/sync/engine";
import { classifySyncError, SyncError, syncErrorMessage, SYNC_ERROR_CODES } from "@/lib/sync/errors";
import { localDbName, openLocalDb } from "@/lib/sync/local-db";
import {
  getOfflineEnabled,
  OFFLINE_FLAG_KEY,
  setOfflineEnabled,
  subscribeOfflineEnabled,
} from "@/lib/sync/offline-flag";
import { estimateStorage, requestPersistentStorage } from "@/lib/sync/storage";
import type { RemoteRow } from "@/lib/sync/types";
import { isoAt, makeEnvelope } from "./fake-remote";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("resolveConflict", () => {
  it("prefers the newer client_updated_at and gives ties to the server", () => {
    expect(resolveConflict(isoAt(2), isoAt(1))).toBe("local");
    expect(resolveConflict(isoAt(1), isoAt(2))).toBe("server");
    expect(resolveConflict(isoAt(1), isoAt(1))).toBe("server");
    expect(resolveConflict(isoAt(1), "2026-11-28T10:01:00+00:00")).toBe("server");
  });

  it("handles missing or invalid timestamps", () => {
    expect(resolveConflict(null, isoAt(1))).toBe("server");
    expect(resolveConflict(isoAt(1), null)).toBe("local");
    expect(resolveConflict(null, null)).toBe("server");
    expect(resolveConflict("garbage", isoAt(1))).toBe("server");
  });
});

describe("classifySyncError", () => {
  it("maps server and network failures to codes", () => {
    expect(classifySyncError(new TypeError("Failed to fetch")).code).toBe("network");
    expect(classifySyncError({ message: "TypeError: fetch failed", code: "" }).code).toBe("network");
    expect(classifySyncError({ message: "VAULT_COLLECTION_MISMATCH", code: "22023" })).toMatchObject({
      code: "collection_mismatch",
      permanent: true,
    });
    expect(classifySyncError({ message: "VAULT_QUOTA_EXCEEDED", code: "P0001" }).code).toBe("quota_exceeded");
    expect(classifySyncError({ message: "x", code: "23514" })).toMatchObject({ code: "invalid_item", permanent: true });
    expect(classifySyncError({ message: "JWT expired", code: "PGRST303" })).toMatchObject({ code: "auth", permanent: false });
    expect(classifySyncError({ message: "", code: "", status: 401 }).code).toBe("auth");
    expect(classifySyncError({ message: "bad gateway", code: "", status: 502 })).toMatchObject({ code: "server", permanent: false });
    expect(classifySyncError({ message: "boom", code: "XX000" }).code).toBe("server");
  });

  it("uses fixed messages that never echo server text", () => {
    const err = classifySyncError({ message: "secret-ish detail", code: "XX000" });
    expect(err.message).not.toContain("secret");
    for (const code of SYNC_ERROR_CODES) expect(syncErrorMessage(code)).toBe(new SyncError(code).message);
  });
});

describe("overlayOutbox", () => {
  it("overlays pending writes on top of known server rows", () => {
    const base: RemoteRow = {
      id: "a",
      collection: "notes",
      envelope: makeEnvelope(),
      revision: 4,
      deleted: false,
      key_version: 1,
      client_updated_at: isoAt(0),
      updated_at: isoAt(0),
      seq: 9,
    };
    const rows = overlayOutbox(new Map([["a", base]]), [
      {
        id: "a",
        collection: "notes",
        envelope: null,
        deleted: true,
        clientUpdatedAt: isoAt(1),
        baseRevision: 4,
        order: 1,
        version: 1,
      },
      {
        id: "b",
        collection: "notes",
        envelope: base.envelope,
        deleted: false,
        clientUpdatedAt: isoAt(2),
        baseRevision: 0,
        order: 2,
        version: 1,
      },
    ]);
    expect(rows).toEqual([
      expect.objectContaining({ id: "a", deleted: true, envelope: null, revision: 4, seq: 9, pending: true }),
      expect.objectContaining({ id: "b", revision: 0, seq: 0, pending: true }),
    ]);
  });
});

describe("local db", () => {
  it("validates the user id used for the database name", () => {
    expect(localDbName("abc-123")).toBe("vault-abc-123");
    expect(() => localDbName("../x")).toThrow(SyncError);
  });

  it("completes, rebases and discards outbox entries by version", async () => {
    const db = openLocalDb(randomUUID());
    const change = { id: "i", collection: "notes" as const, envelope: makeEnvelope(), clientUpdatedAt: isoAt(1) };
    const [first] = await db.enqueueAll([{ change, baseRevision: 3, order: 1 }]);
    expect(first).toMatchObject({ baseRevision: 3, version: 1 });
    const [second] = await db.enqueueAll([{ change: { ...change, clientUpdatedAt: isoAt(2) }, baseRevision: 99, order: 2 }]);
    expect(second).toMatchObject({ baseRevision: 3, version: 2, order: 1 });

    expect(await db.completeOutbox("i", 1, 4)).toBe("rebased");
    expect((await db.readOutbox()).entries[0]).toMatchObject({ baseRevision: 4, version: 2 });
    expect(await db.discardOutbox("i", 1)).toBe(false);
    expect(await db.completeOutbox("i", 2, 5)).toBe("removed");
    expect(await db.countOutbox()).toEqual({ pending: 0, failed: 0, failedCode: undefined });

    await db.enqueueAll([{ change, baseRevision: 0, order: 3 }]);
    await db.markOutboxFailed("i", 1, "invalid_item");
    expect(await db.countOutbox()).toEqual({ pending: 0, failed: 1, failedCode: "invalid_item" });
    expect(await db.resetFailedOutbox()).toBe(1);
    expect(await db.countOutbox()).toMatchObject({ pending: 1, failed: 0 });
    await db.destroy();
  });

  it("queues a batch in one transaction, so a failed write leaves none of it behind", async () => {
    const db = openLocalDb(randomUUID());
    const entry = (id: string, envelope: unknown = makeEnvelope()) => ({
      change: { id, collection: "notes" as const, envelope: envelope as ReturnType<typeof makeEnvelope>, clientUpdatedAt: isoAt(1) },
      baseRevision: 0,
      order: 1,
    });
    await db.enqueueAll([entry("kept")]);
    await expect(db.enqueueAll([entry("bank"), entry("kept"), entry("log", { v: () => 1 })])).rejects.toMatchObject({ code: "local_storage" });
    const { entries } = await db.readOutbox();
    expect(entries.map(({ id, version }) => [id, version])).toEqual([["kept", 1]]);
    await db.enqueueAll([entry("bank"), entry("log")]);
    expect([...(await db.outboxIds())].sort()).toEqual(["bank", "kept", "log"]);
    db.close();
  });

  it("keeps the live mirror untouched until staging is committed", async () => {
    const db = openLocalDb(randomUUID());
    const row = (id: string, seq: number): RemoteRow => ({
      id,
      collection: "notes",
      envelope: makeEnvelope(),
      revision: 1,
      deleted: false,
      key_version: 1,
      client_updated_at: null,
      updated_at: isoAt(0),
      seq,
    });
    await db.writePage("items", [row("old", 1)], 1);
    await db.writePage("staging", [row("n1", 1), row("n2", 2)], 2);
    expect((await db.readMirror()).rows.map((r) => r.id)).toEqual(["old"]);
    expect(await db.readSyncMeta()).toMatchObject({ cursor: 1, stagingCursor: 2, ready: false });
    expect(await db.commitStaging()).toBe(2);
    expect((await db.readMirror()).rows.map((r) => r.id)).toEqual(["n1", "n2"]);
    expect(await db.readSyncMeta()).toMatchObject({ cursor: 2, stagingCursor: 0, ready: true, corrupt: false });
    await db.destroy();
  });
});

function fakeWindow() {
  const store = new Map<string, string>();
  const target = new EventTarget();
  const win = Object.assign(target, {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  });
  vi.stubGlobal("window", win);
  return { store, win };
}

describe("offline flag", () => {
  it("is false and inert without a window", () => {
    expect(getOfflineEnabled()).toBe(false);
    expect(() => setOfflineEnabled(true)).not.toThrow();
    expect(subscribeOfflineEnabled(() => {})).toBeTypeOf("function");
  });

  it("persists under vault:offline-enabled and notifies subscribers", () => {
    const { store, win } = fakeWindow();
    const seen: boolean[] = [];
    const unsubscribe = subscribeOfflineEnabled((v) => seen.push(v));
    setOfflineEnabled(true);
    expect(store.get(OFFLINE_FLAG_KEY)).toBe("1");
    expect(OFFLINE_FLAG_KEY).toBe("vault:offline-enabled");
    expect(getOfflineEnabled()).toBe(true);
    setOfflineEnabled(false);
    expect(store.has(OFFLINE_FLAG_KEY)).toBe(false);
    const storageEvent = Object.assign(new Event("storage"), { key: OFFLINE_FLAG_KEY });
    win.dispatchEvent(storageEvent);
    unsubscribe();
    setOfflineEnabled(true);
    expect(seen).toEqual([true, false, false]);
  });

  it("survives a throwing localStorage", () => {
    const win = new EventTarget();
    Object.defineProperty(win, "localStorage", {
      get() {
        throw new Error("denied");
      },
    });
    vi.stubGlobal("window", win);
    expect(getOfflineEnabled()).toBe(false);
    expect(() => setOfflineEnabled(true)).not.toThrow();
  });

  it("defaults on in the Android app until the user turns it off", () => {
    const { store, win } = fakeWindow();
    Object.assign(win, { Capacitor: { isNativePlatform: () => true, getPlatform: () => "android" } });
    expect(getOfflineEnabled()).toBe(true);
    expect(store.get(OFFLINE_FLAG_KEY)).toBe("1");
    setOfflineEnabled(false);
    expect(getOfflineEnabled()).toBe(false);
    expect(getOfflineEnabled()).toBe(false);
  });

  it("stays off by default in a browser", () => {
    const { store } = fakeWindow();
    expect(getOfflineEnabled()).toBe(false);
    expect(store.has(OFFLINE_FLAG_KEY)).toBe(false);
  });
});

describe("storage helpers", () => {
  it("returns null/false when the Storage API is unavailable", async () => {
    vi.stubGlobal("navigator", {});
    expect(await estimateStorage()).toBeNull();
    expect(await requestPersistentStorage()).toBe(false);
  });

  it("reports usage, quota and persistence", async () => {
    vi.stubGlobal("navigator", {
      storage: {
        estimate: async () => ({ usage: 10, quota: 100 }),
        persisted: async () => true,
        persist: async () => true,
      },
    });
    expect(await estimateStorage()).toEqual({ usageBytes: 10, quotaBytes: 100, persisted: true });
    expect(await requestPersistentStorage()).toBe(true);
  });
});
