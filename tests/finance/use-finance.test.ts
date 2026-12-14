import { describe, expect, it, vi } from "vitest";
import { createFinance } from "@/lib/finance/use-finance";
import type { Debt, Transaction } from "@/lib/types";
import type { CommitSave, VaultState } from "@/lib/vault-store-core";
import { vaultState } from "../dashboard/fixtures";
import { account } from "../relations/fixtures";

const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/lib/vault-store", () => ({ useVault: () => ({}) }));

const ON = "2026-12-01";

function world() {
  let state = vaultState({ bankAccounts: [account("a1", { balance: 1000 }), account("a2", { balance: 0 })] }, { debts: [], transactions: [], reminders: [] });
  const set = (key: string, items: { id: string }[]) => void (state = { ...state, [key]: items } as VaultState);
  const list = (key: string) => (state as unknown as Record<string, { id: string }[]>)[key];
  const calls: string[] = [];
  const actions = {
    settlePending: vi.fn(async () => {
      calls.push("settle");
      return true;
    }),
    flush: vi.fn(async (): Promise<VaultState | null> => {
      calls.push("read");
      return state;
    }),
    commitSaved: vi.fn(async (saves: readonly CommitSave[]) => {
      calls.push("commit");
      for (const { key, item } of saves) set(key, [...list(key).filter(({ id }) => id !== item.id), item]);
      return true;
    }),
    remove: vi.fn((key: string, id: string) => {
      set(key, list(key).filter((item) => item.id !== id));
      return () => undefined;
    }),
  };
  const balances = () => Object.fromEntries(state.bankAccounts.map(({ id, balance }) => [id, balance]));
  return { actions, calls, balances, state: () => state, finance: createFinance(actions as unknown as Parameters<typeof createFinance>[0]) };
}

const transfer = { fromAccountId: "a1", toAccountId: "a2", amount: 600, on: ON };

describe("createFinance", () => {
  it("settles pending changes, reads, then commits once", async () => {
    vi.useFakeTimers({ now: new Date(`${ON}T15:00:00`), toFake: ["Date"] });
    const { finance, calls, balances } = world();
    expect(await finance.transfer(transfer)).toMatchObject({ ok: true, duplicate: false });
    expect(calls).toEqual(["settle", "read", "commit"]);
    expect(balances()).toEqual({ a1: 400, a2: 600 });
    vi.useRealTimers();
  });

  it("posts a double tap once and runs different actions one after another", async () => {
    const { finance, actions, balances } = world();
    const [first, second, third] = await Promise.all([finance.transfer(transfer), finance.transfer(transfer), finance.transfer({ ...transfer, amount: 500 })]);
    expect(first).toBe(second);
    expect(third).toMatchObject({ ok: false });
    expect(actions.commitSaved).toHaveBeenCalledTimes(1);
    expect(balances()).toEqual({ a1: 400, a2: 600 });
  });

  it("changes nothing when pending changes can't settle, the vault is locked or saving fails", async () => {
    const { finance, actions } = world();
    actions.settlePending.mockResolvedValueOnce(false);
    expect(await finance.transfer(transfer)).toMatchObject({ ok: false, reason: expect.stringContaining("synced") });
    actions.flush.mockResolvedValueOnce(null);
    expect(await finance.transfer(transfer)).toMatchObject({ ok: false, reason: expect.stringContaining("locked") });
    expect(actions.commitSaved).not.toHaveBeenCalled();
    actions.commitSaved.mockResolvedValueOnce(false);
    expect(await finance.transfer(transfer)).toMatchObject({ ok: false, reason: expect.stringContaining("couldn't be saved") });
  });

  it("waits for the write, holding a double tap until it ends, and allows a retry after it fails", async () => {
    const { finance, actions, balances } = world();
    let finish: (saved: boolean) => void = () => undefined;
    actions.commitSaved.mockImplementationOnce(() => new Promise<boolean>((resolve) => void (finish = resolve)));
    const done = vi.fn();
    const first = finance.transfer(transfer);
    void first.then(done);
    await vi.waitFor(() => expect(actions.commitSaved).toHaveBeenCalledTimes(1));
    const second = finance.transfer(transfer);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(second).toBe(first);
    expect(done).not.toHaveBeenCalled();
    finish(false);
    expect(await first).toMatchObject({ ok: false });
    expect(actions.commitSaved).toHaveBeenCalledTimes(1);
    expect(balances()).toEqual({ a1: 1000, a2: 0 });
    expect(await finance.transfer(transfer)).toMatchObject({ ok: true, duplicate: false });
    expect(balances()).toEqual({ a1: 400, a2: 600 });
  });

  it("says so when an undo can't be saved, and lets it be tried again", async () => {
    const { finance, actions, balances } = world();
    const result = await finance.transfer(transfer);
    if (!result.ok) throw new Error(result.reason);
    actions.commitSaved.mockResolvedValueOnce(false);
    result.undo();
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("couldn't be saved")));
    expect(balances()).toEqual({ a1: 400, a2: 600 });
    result.undo();
    await vi.waitFor(() => expect(balances()).toEqual({ a1: 1000, a2: 0 }));
  });

  it("undoes once and keeps the history", async () => {
    const { finance, balances, state } = world();
    const result = await finance.transfer(transfer);
    if (!result.ok) throw new Error(result.reason);
    result.undo();
    result.undo();
    await vi.waitFor(() => expect(balances()).toEqual({ a1: 1000, a2: 0 }));
    expect(state().transactions.filter(({ undo }: Transaction) => undo)).toHaveLength(2);
    expect(state().transactions).toHaveLength(4);
  });

  it("undoing a new debt removes it", async () => {
    const { finance, state } = world();
    const debt: Debt = { id: "d1", direction: "i-owe", counterparty: "Ravi", amount: 10, createdAt: ON, updatedAt: ON };
    const result = await finance.saveDebt(debt);
    expect(state().debts).toHaveLength(1);
    if (result.ok) result.undo();
    await vi.waitFor(() => expect(state().debts).toEqual([]));
  });
});
