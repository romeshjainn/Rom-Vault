// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateVaultKey } from "@/lib/crypto/keys";
import { clearSmsState } from "@/lib/sms/state-store";
import { account } from "../relations/fixtures";
import { createFakeEngine, createFakeServices, encryptedRow, USER_ID } from "../store/fake-engine";

const key = await generateVaultKey();
const native = vi.hoisted(() => ({ android: true, permission: "granted", requested: "granted", read: vi.fn(), settings: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/vault/session-provider", () => ({ useVaultSession: () => ({ userId: USER_ID, getVaultKey: () => key, onLock: () => () => undefined }) }));
vi.mock("@/lib/sms/native", () => ({
  isNativeAndroid: () => native.android,
  loadSmsReader: async () => ({
    checkPermission: async () => native.permission,
    requestPermission: async () => (native.permission = native.requested),
    openSettings: native.settings,
    read: native.read,
  }),
}));

const { VaultStoreProvider, useVault } = await import("@/lib/vault-store");
const { SmsSyncProvider, needsRemotePull } = await import("@/components/money/sms-sync-provider");
const { SmsSyncStatus } = await import("@/components/money/sms-sync-status");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
const probe: { balance?: number } = {};

function Probe({ onBalance }: { onBalance: (balance?: number) => void }) {
  onBalance(useVault().bankAccounts[0]?.balance);
  return null;
}

beforeEach(() => {
  Object.assign(native, { android: true, permission: "granted", requested: "granted" });
  native.settings.mockReset().mockResolvedValue(undefined);
  native.read.mockReset().mockImplementation(async ({ until }: { until: number }) => ({
    messages: [{ address: "VM-HDFCBK", body: "Rs.100.00 debited from a/c XX5678. Avl bal Rs 900.00", date: until - 1000 }],
    hasMore: false,
    next: until,
  }));
  probe.balance = undefined;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  await clearSmsState(USER_ID);
  document.body.innerHTML = "";
});

async function render() {
  const engine = createFakeEngine([await encryptedRow(key, "bankAccounts", account("a1", { balance: 1000, balanceUpdatedOn: "2026-01-01T00:00:00.000Z" }) as unknown as Record<string, unknown>)]);
  const deps = { userId: USER_ID, getVaultKey: () => key, createEngine: () => engine, createServices: () => createFakeServices() };
  await act(async () => {
    root.render(
      <VaultStoreProvider deps={deps}>
        <SmsSyncProvider>
          <Probe onBalance={(balance) => void (probe.balance = balance)} />
          <SmsSyncStatus />
        </SmsSyncProvider>
      </VaultStoreProvider>
    );
  });
  await until(() => expect(probe.balance).toBeDefined());
}

const until = (check: () => void) =>
  vi.waitFor(async () => {
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 10))));
    check();
  }, 10_000);
const button = (name: string) => [...container.querySelectorAll("button")].find((el) => el.textContent === name || el.getAttribute("aria-label") === name);

describe("SMS sync on launch", () => {
  it("updates balances without a tap and shows the result", async () => {
    await render();
    await until(() => expect(container.textContent).toContain("1 message, 1 balance update"));
    expect(probe.balance).toBe(900);
    expect(native.read).toHaveBeenCalledTimes(1);
  });

  it("syncs again on tap but not on an immediate resume", async () => {
    await render();
    await until(() => expect(container.textContent).toContain("1 balance update"));
    await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
    expect(native.read).toHaveBeenCalledTimes(1);
    await act(async () => button("Sync bank SMS now")?.click());
    await until(() => expect(native.read).toHaveBeenCalledTimes(2));
  });

  it("asks for permission only when turned on", async () => {
    native.permission = "prompt";
    await render();
    await until(() => expect(button("Turn on")).toBeTruthy());
    expect(native.read).not.toHaveBeenCalled();
    await act(async () => button("Turn on")?.click());
    await until(() => expect(probe.balance).toBe(900));
  });

  it("points to settings when access is denied", async () => {
    native.permission = "denied";
    await render();
    await until(() => expect(button("Settings")).toBeTruthy());
    await act(async () => button("Settings")?.click());
    await until(() => expect(native.settings).toHaveBeenCalled());
    expect(native.read).not.toHaveBeenCalled();
  });

  it("reports a read failure without touching balances", async () => {
    native.read.mockRejectedValue(Object.assign(new Error("x"), { code: "unavailable" }));
    await render();
    await until(() => expect(container.textContent).toContain("inbox couldn't be read"));
    expect(probe.balance).toBe(1000);
  });

  it("does nothing on the web", async () => {
    native.android = false;
    await render();
    expect(container.textContent).toBe("");
    expect(native.read).not.toHaveBeenCalled();
  });
});

describe("remote refresh before an automatic SMS sync", () => {
  type Status = { state: "idle" | "syncing"; pending: number; failed: number; offlineReady: boolean; lastSyncAt?: string };
  const fakeEngine = (initial: Status) => {
    const listeners = new Set<(status: Status) => void>();
    let status = initial;
    return {
      get status() {
        return status;
      },
      subscribe: (listener: (status: Status) => void) => {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      },
      publish: (next: Status) => {
        status = next;
        for (const listener of [...listeners]) listener(next);
      },
    };
  };
  const base = { pending: 0, failed: 0, offlineReady: false };

  it("pulls when there is no engine or the last sync is old", async () => {
    expect(await needsRemotePull(null)).toBe(true);
    expect(await needsRemotePull(fakeEngine({ ...base, state: "idle" }))).toBe(true);
    expect(await needsRemotePull(fakeEngine({ ...base, state: "idle", lastSyncAt: new Date(Date.now() - 5 * 60_000).toISOString() }))).toBe(true);
  });

  it("reuses the engine's own resume sync instead of forcing another", async () => {
    expect(await needsRemotePull(fakeEngine({ ...base, state: "idle", lastSyncAt: new Date().toISOString() }))).toBe(false);
    const engine = fakeEngine({ ...base, state: "syncing", lastSyncAt: new Date(Date.now() - 5 * 60_000).toISOString() });
    const result = needsRemotePull(engine);
    engine.publish({ ...base, state: "idle", lastSyncAt: new Date().toISOString() });
    expect(await result).toBe(false);
  });
});
