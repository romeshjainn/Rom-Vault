// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateVaultKey } from "@/lib/crypto/keys";
import type { Envelope } from "@/lib/crypto/types";
import type { PendingStorage } from "@/lib/transactions/pending-store";
import { account } from "../relations/fixtures";
import { createFakeEngine, createFakeServices, encryptedRow, USER_ID, type FakeEngine } from "./fake-engine";

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
const toast = vi.hoisted(() => ({ success: vi.fn(), dismiss: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), toast) }));

const { VaultStoreProvider, useVault, usePendingTransactions } = await import("@/lib/vault-store");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const probe: { vault?: ReturnType<typeof useVault>; pending?: ReturnType<typeof usePendingTransactions> } = {};

function Probe({ onRender }: { onRender: (vault: ReturnType<typeof useVault>, pending: ReturnType<typeof usePendingTransactions>) => void }) {
  onRender(useVault(), usePendingTransactions());
  return null;
}

function memoryStorage(): PendingStorage {
  const saved = new Map<string, Envelope>();
  return {
    read: async (userId) => saved.get(userId),
    write: async (userId, envelope) => void saved.set(userId, envelope),
    clear: async (userId) => void saved.delete(userId),
  };
}

let container: HTMLDivElement;
let root: Root;
let engine: FakeEngine;

beforeEach(() => {
  toast.error.mockClear();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function render() {
  const key = await generateVaultKey();
  engine = createFakeEngine([
    await encryptedRow(key, "bankAccounts", account("a1", { balance: 1000 }) as unknown as Record<string, unknown>),
    await encryptedRow(key, "bankAccounts", account("a2", { balance: 200 }) as unknown as Record<string, unknown>),
  ]);
  const deps = { userId: USER_ID, getVaultKey: () => key, createEngine: () => engine, createServices: () => createFakeServices(), native: true, pendingStorage: memoryStorage() };
  await act(async () => {
    root.render(
      <VaultStoreProvider deps={deps}>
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
    await vi.waitFor(() => expect(probe.vault!.bankAccounts).toHaveLength(2));
  });
}

describe("commit on Android with pending balance changes", () => {
  it("refuses to write a money item that still has pending changes, so they are never applied twice", async () => {
    await render();
    const a1 = probe.vault!.bankAccounts.find((item) => item.id === "a1")!;
    await act(async () => probe.vault!.actions.save("bankAccounts", { ...a1, balance: 900 }, { source: "manual" }));
    await act(async () => {
      await vi.waitFor(() => expect(probe.pending!.entries).toHaveLength(1));
    });
    const before = engine.enqueued.length;

    let result = true;
    await act(async () => {
      result = probe.vault!.actions.commit([{ key: "bankAccounts", item: { ...a1, balance: 1900 } }]);
    });

    expect(result).toBe(false);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(engine.enqueued.length).toBe(before);
    expect(probe.vault!.bankAccounts.find((item) => item.id === "a1")!.balance).toBe(900);
  });

  it("commits money items without pending changes straight to the store", async () => {
    await render();
    const a1 = probe.vault!.bankAccounts.find((item) => item.id === "a1")!;
    const a2 = probe.vault!.bankAccounts.find((item) => item.id === "a2")!;
    await act(async () => probe.vault!.actions.save("bankAccounts", { ...a1, balance: 900 }, { source: "manual" }));

    let result = false;
    await act(async () => {
      result = probe.vault!.actions.commit([{ key: "bankAccounts", item: { ...a2, balance: 700 } }]);
    });

    expect(result).toBe(true);
    expect(probe.vault!.bankAccounts.find((item) => item.id === "a2")!.balance).toBe(700);
    expect(probe.vault!.transactions).toEqual([]);
  });
});
