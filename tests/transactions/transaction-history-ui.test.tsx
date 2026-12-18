// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateVaultKey } from "@/lib/crypto/keys";
import type { Envelope } from "@/lib/crypto/types";
import { resetShownAmounts } from "@/lib/show-amounts";
import type { PendingStorage } from "@/lib/transactions/pending-store";
import type { BankAccount } from "@/lib/types";
import { account } from "../relations/fixtures";
import { createFakeEngine, createFakeServices, encryptedRow, USER_ID, type FakeEngine } from "../store/fake-engine";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined, prefetch: () => undefined }),
  usePathname: () => "/",
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/vault/session-provider", () => ({
  useVaultSession: () => ({ status: "unlocked", userId: USER_ID, getVaultKey: () => null, lock: () => undefined, onLock: () => () => undefined }),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), dismiss: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), toast) }));

const { VaultStoreProvider, useVault, useVaultSync } = await import("@/lib/vault-store");
const { QuickUpdateView } = await import("@/components/money/quick-update-view");
const { TransactionHistory } = await import("@/components/money/transaction-history");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
const probe: { vault?: ReturnType<typeof useVault>; sync?: ReturnType<typeof useVaultSync> } = {};

let container: HTMLDivElement;
let root: Root;
let engine: FakeEngine;

beforeEach(() => {
  toast.success.mockClear();
  toast.error.mockClear();
  window.matchMedia = ((query: string) => ({
    matches: true,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
  window.HTMLElement.prototype.scrollIntoView ??= () => undefined;
  window.HTMLElement.prototype.scrollTo = () => undefined;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  resetShownAmounts();
});

function Probe({ onRender }: { onRender: (vault: ReturnType<typeof useVault>, sync: ReturnType<typeof useVaultSync>) => void }) {
  onRender(useVault(), useVaultSync());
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

async function render(native: boolean, accounts: BankAccount[]) {
  const key = await generateVaultKey();
  engine = createFakeEngine([
    await encryptedRow(key, "preferences", { maskByDefault: false }, { id: "preferences" }),
    ...(await Promise.all(accounts.map((item) => encryptedRow(key, "bankAccounts", item as unknown as Record<string, unknown>)))),
  ]);
  const deps = {
    userId: USER_ID,
    getVaultKey: () => key,
    createEngine: () => engine,
    createServices: () => createFakeServices(),
    native,
    pendingStorage: memoryStorage(),
  };
  await act(async () => {
    root.render(
      <VaultStoreProvider deps={deps}>
        <Probe
          onRender={(vault, sync) => {
            probe.vault = vault;
            probe.sync = sync;
          }}
        />
        <QuickUpdateView />
        <TransactionHistory show />
      </VaultStoreProvider>
    );
  });
  await act(async () => {
    await vi.waitFor(() => expect(probe.vault!.bankAccounts).toHaveLength(accounts.length));
  });
}

async function setBalance(id: string, value: string) {
  await act(async () => document.getElementById(id)!.focus());
  await act(async () => {
    const field = document.getElementById(id) as HTMLInputElement;
    valueSetter.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => document.getElementById(id)!.blur());
}

function button(name: string) {
  return [...container.querySelectorAll<HTMLButtonElement>("button")].find((el) => (el.textContent ?? "").includes(name));
}

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));

describe("transaction history on the web", () => {
  it("saves balance changes and their log entry straight to the database", async () => {
    await render(false, [account("a1", { balance: 1000 })]);
    await setBalance("quick-a1", "600");
    await act(async () => {
      await vi.waitFor(() => expect(engine.enqueued.map((change) => change.collection)).toEqual(["bankAccounts", "transactions"]));
    });
    expect(button("Sync transaction records")).toBeUndefined();
    expect(container.textContent).toContain("Balance set");
    expect(container.textContent).not.toContain("Pending");
  });
});

describe("transaction history on Android", () => {
  it("keeps changes on the phone until Sync transaction records is tapped", async () => {
    await render(true, [account("a1", { balance: 1000 })]);
    await setBalance("quick-a1", "600");
    await settle();

    expect(probe.vault!.bankAccounts[0].balance).toBe(600);
    expect(engine.enqueued).toHaveLength(0);
    expect(container.textContent).toContain("Pending");
    expect(container.textContent).toContain("1 change saved on this phone only");

    await act(async () => {
      await probe.sync!.syncNow();
    });
    await settle();
    expect(engine.enqueued).toHaveLength(0);

    await act(async () => button("Sync transaction records")!.click());
    await act(async () => {
      await vi.waitFor(() => expect(engine.enqueued.map((change) => change.collection)).toEqual(["bankAccounts", "transactions"]));
    });
    await settle();
    expect(probe.vault!.bankAccounts[0].balance).toBe(600);
    expect(container.textContent).not.toContain("Pending");
    expect(button("Sync transaction records")!.disabled).toBe(true);
    expect(toast.success).toHaveBeenCalledWith("1 transaction record synced.");
  });

  it("syncs other edits to the item without the pending balance", async () => {
    await render(true, [account("a1", { balance: 1000 })]);
    await setBalance("quick-a1", "600");
    await settle();
    const shown = probe.vault!.bankAccounts[0];
    await act(async () => probe.vault!.actions.save("bankAccounts", { ...shown, nickname: "Main" }));
    await settle();
    expect(engine.enqueued.map((change) => change.collection)).toEqual(["bankAccounts"]);
    expect(probe.vault!.bankAccounts[0]).toMatchObject({ nickname: "Main", balance: 600 });
  });
});
