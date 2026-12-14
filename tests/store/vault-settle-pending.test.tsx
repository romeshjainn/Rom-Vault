// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateVaultKey } from "@/lib/crypto/keys";
import type { Envelope } from "@/lib/crypto/types";
import type { SyncStatus } from "@/lib/sync/types";
import { createPendingQueue, type PendingStorage } from "@/lib/transactions/pending-store";
import type { Transaction } from "@/lib/types";
import { account } from "../relations/fixtures";
import { createFakeEngine, createFakeServices, encryptedRow, USER_ID, type FakeEngine } from "./fake-engine";

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), dismiss: vi.fn(), error: vi.fn() }) }));

const { VaultStoreProvider, useVault, usePendingTransactions } = await import("@/lib/vault-store");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const probe: { vault?: ReturnType<typeof useVault>; pending?: ReturnType<typeof usePendingTransactions> } = {};

function Probe({ onRender }: { onRender: (vault: ReturnType<typeof useVault>, pending: ReturnType<typeof usePendingTransactions>) => void }) {
  onRender(useVault(), usePendingTransactions());
  return null;
}

const spent = (id: string, delta: number): Transaction => ({
  id,
  source: "manual",
  target: { collection: "bankAccounts", id: "a1" },
  title: "Bank",
  at: "2026-12-01T10:00:00.000Z",
  device: "android",
  from: 1000,
  to: 1000 + delta,
  mode: "spent",
  delta,
});

let container: HTMLDivElement;
let root: Root;
let engine: FakeEngine;
let key: CryptoKey;
let storage: PendingStorage;
let lock: () => void;

beforeEach(async () => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  key = await generateVaultKey();
  const saved = new Map<string, Envelope>();
  storage = {
    read: async (userId) => saved.get(userId),
    write: async (userId, envelope) => void saved.set(userId, envelope),
    clear: async (userId) => void saved.delete(userId),
  };
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const bank = (balance: number) => encryptedRow(key, "bankAccounts", account("a1", { balance }) as unknown as Record<string, unknown>);

async function savedEntries() {
  const queue = createPendingQueue({ userId: USER_ID, vaultKey: key, storage });
  await queue.load();
  return queue.entries();
}

async function render({ native = true, queued = [] as Transaction[], asSyncEngine = false } = {}) {
  const seed = createPendingQueue({ userId: USER_ID, vaultKey: key, storage });
  for (const entry of queued) await seed.add(entry);
  engine = createFakeEngine([await bank(1000)]);
  if (asSyncEngine)
    Object.assign(engine, { setOfflineEnabled: async () => undefined, cacheAttachment: async () => undefined, onSecurityReset: () => () => undefined });
  const deps = { userId: USER_ID, getVaultKey: () => key, createEngine: () => engine, createServices: () => createFakeServices(), native, pendingStorage: storage };
  const onLock = (listener: () => void) => {
    lock = listener;
    return () => undefined;
  };
  await act(async () => {
    root.render(
      <VaultStoreProvider deps={deps} onLock={onLock}>
        <Probe
          onRender={(vault, pending) => {
            probe.vault = vault;
            probe.pending = pending;
          }}
        />
      </VaultStoreProvider>
    );
  });
  await act(async () => {
    await vi.waitFor(() => expect(probe.vault!.bankAccounts).toHaveLength(1));
    await vi.waitFor(() => expect(probe.pending!.entries).toHaveLength(native ? queued.length : 0));
  });
}

async function settle(calls = 1) {
  let results: boolean[] = [];
  await act(async () => {
    results = await Promise.all(Array.from({ length: calls }, () => probe.vault!.actions.settlePending()));
  });
  return results;
}

describe("settlePending", () => {
  it("does nothing off Android", async () => {
    await render({ native: false });
    expect(await settle()).toEqual([true]);
    expect(engine.enqueued).toEqual([]);
  });

  it("replays onto the balance pulled from the server, then lets commit write", async () => {
    await render({ queued: [spent("t1", -100)], asSyncEngine: true });
    engine.pullOnSync = [await bank(5000)];
    expect(await settle()).toEqual([true]);
    expect(probe.vault!.bankAccounts[0].balance).toBe(4900);
    expect(probe.vault!.transactions.map((entry) => entry.id)).toEqual(["t1"]);
    expect(await savedEntries()).toEqual([]);

    let committed = false;
    await act(async () => {
      committed = probe.vault!.actions.commit([{ key: "bankAccounts", item: { ...probe.vault!.bankAccounts[0], balance: 6000 } }]);
    });
    expect(committed).toBe(true);
    expect(probe.vault!.bankAccounts[0].balance).toBe(6000);
  });

  it("applies each change once when called concurrently", async () => {
    await render({ queued: [spent("t1", -100), spent("t2", -50)] });
    expect(await settle(3)).toEqual([true, true, true]);
    expect(probe.vault!.bankAccounts[0].balance).toBe(850);
    expect(probe.vault!.transactions).toHaveLength(2);
    expect(engine.enqueued.filter((change) => change.collection === "transactions")).toHaveLength(2);
  });

  it("settles a change made just before the call", async () => {
    await render();
    let settled = false;
    await act(async () => {
      probe.vault!.actions.save("bankAccounts", { ...probe.vault!.bankAccounts[0], balance: 900 }, { source: "manual" });
      settled = await probe.vault!.actions.settlePending();
    });
    expect(settled).toBe(true);
    expect(probe.vault!.bankAccounts[0].balance).toBe(900);
    expect(await savedEntries()).toEqual([]);
  });

  it.each([
    ["offline", { state: "offline", errorCode: "network" }],
    ["the server can't be read", { state: "error", errorCode: "server" }],
  ] as const)("keeps the queue and writes nothing when %s", async (_name, patch) => {
    await render({ queued: [spent("t1", -100)], asSyncEngine: true });
    engine.syncNow = async () => ({ pending: 0, failed: 0, offlineReady: false, ...patch }) as SyncStatus;
    expect(await settle()).toEqual([false]);
    expect(engine.enqueued).toEqual([]);
    expect(await savedEntries()).toHaveLength(1);
  });

  it("still settles when only a rejected item is stuck in the outbox", async () => {
    await render({ queued: [spent("t1", -100)], asSyncEngine: true });
    engine.syncNow = async () => ({ state: "error", pending: 0, failed: 1, offlineReady: false, errorCode: "invalid_item" });
    expect(await settle()).toEqual([true]);
    expect(probe.vault!.bankAccounts[0].balance).toBe(900);
  });

  it("keeps the queue when the vault locks during the pull", async () => {
    await render({ queued: [spent("t1", -100)], asSyncEngine: true });
    const syncNow = engine.syncNow;
    engine.syncNow = async () => {
      lock();
      return syncNow();
    };
    expect(await settle()).toEqual([false]);
    expect(await savedEntries()).toHaveLength(1);
  });

  it.each(["bankAccounts", "transactions"])("applies each change once when the first try couldn't write to %s", async (failing) => {
    await render({ queued: [spent("t1", -200), spent("t2", -50)] });
    const { enqueue } = engine;
    let failures = 1;
    engine.enqueue = async (change) => {
      if (change.collection === failing && failures-- > 0) throw new Error("full");
      return enqueue(change);
    };
    expect(await settle()).toEqual([false]);
    expect(probe.vault!.transactions).toEqual([]);
    expect(engine.enqueued).toEqual([]);
    expect(await savedEntries()).toHaveLength(2);

    expect(await settle()).toEqual([true]);
    expect(probe.vault!.bankAccounts[0].balance).toBe(750);
    expect(probe.vault!.transactions.map((entry) => entry.id).sort()).toEqual(["t1", "t2"]);
    expect(await savedEntries()).toEqual([]);
  });

  it("keeps the queue when the device can't store the change", async () => {
    await render({ queued: [spent("t1", -100)] });
    engine.enqueue = async () => {
      throw new Error("full");
    };
    expect(await settle()).toEqual([false]);
    expect(await savedEntries()).toHaveLength(1);
  });
});
