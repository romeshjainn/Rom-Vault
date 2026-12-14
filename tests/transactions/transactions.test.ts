import { describe, expect, it, vi } from "vitest";
import { generateVaultKey } from "@/lib/crypto/keys";
import type { Envelope } from "@/lib/crypto/types";
import { planMoneySave, replayPending, withPending, type MoneyItem, type MoneyState } from "@/lib/transactions/balance";
import { createPendingQueue, type PendingStorage } from "@/lib/transactions/pending-store";
import { syncPendingTransactions } from "@/lib/transactions/sync-pending";
import { ledgerPostings } from "@/lib/finance/ledger";
import { matchPostings } from "@/lib/sms/questions";
import type { SmsRecord } from "@/lib/sms/types";
import { smsLogUpdates, smsTransaction } from "@/components/money/sms-sync-provider";
import type { BankAccount, MoneyCollection, Transaction } from "@/lib/types";
import { account, creditCard } from "../relations/fixtures";

const AT = "2026-12-11T10:00:00.000Z";

function pending(id: string, extra: Partial<Transaction>): Transaction {
  return { id, source: "manual", target: { collection: "bankAccounts", id: "a1" }, title: "Salary", at: AT, device: "android", ...extra };
}

function memoryStorage(): PendingStorage & { saved: Map<string, Envelope> } {
  const saved = new Map<string, Envelope>();
  return {
    saved,
    read: async (userId) => saved.get(userId),
    write: async (userId, envelope) => void saved.set(userId, envelope),
    clear: async (userId) => void saved.delete(userId),
  };
}

describe("planMoneySave", () => {
  const base = account("a1", { balance: 1000 });

  it("saves straight away and logs the change on the web", () => {
    const item = { ...base, balance: 800 };
    const plan = planMoneySave({ collection: "bankAccounts", item, base, shown: base, native: false, edit: { source: "manual", mode: "spent", delta: -200 }, id: "t1", at: AT });
    expect(plan.save).toBe(item);
    expect(plan.entry).toMatchObject({ id: "t1", source: "manual", device: "web", from: 1000, to: 800, mode: "spent", delta: -200 });
  });

  it("keeps a balance change on Android out of the item that gets synced", () => {
    const plan = planMoneySave({ collection: "bankAccounts", item: { ...base, balance: 800 }, base, shown: base, native: true, id: "t1", at: AT });
    expect(plan.save).toBeNull();
    expect(plan.entry).toMatchObject({ device: "android", source: "edit", from: 1000, to: 800 });
  });

  it("still syncs other edits on Android, with the synced balance", () => {
    const shown = { ...base, balance: 700 };
    const plan = planMoneySave({ collection: "bankAccounts", item: { ...shown, nickname: "Main" }, base, shown, native: true, id: "t1", at: AT });
    expect(plan.save).toMatchObject({ nickname: "Main", balance: 1000 });
    expect(plan.entry).toBeNull();
  });

  it("does not log anything when the amount is unchanged or the item is new", () => {
    expect(planMoneySave({ collection: "bankAccounts", item: { ...base, nickname: "x" }, base, shown: base, native: false, id: "t", at: AT }).entry).toBeNull();
    expect(planMoneySave({ collection: "bankAccounts", item: base, base: undefined, shown: undefined, native: true, id: "t", at: AT })).toEqual({ save: base, entry: null });
  });
});

describe("withPending", () => {
  it("shows pending set and spend entries on top of the synced balance", () => {
    const state: MoneyState = { bankAccounts: [account("a1", { balance: 1000 }), account("a2", { balance: 50 })], creditCards: [], holdings: [] };
    const next = withPending(state, [pending("p1", { mode: "set", to: 900 }), pending("p2", { mode: "spent", delta: -100, to: 800 })]);
    expect(next.bankAccounts.map((item) => item.balance)).toEqual([800, 50]);
    expect(next.bankAccounts[1]).toBe(state.bankAccounts[1]);
    expect(withPending(state, [])).toBe(state);
  });
});

describe("syncPendingTransactions", () => {
  function setup(entries: Transaction[], accounts: BankAccount[], logged: Transaction[] = []) {
    const state = { bankAccounts: accounts, creditCards: [creditCard("c1")], holdings: [], transactions: logged };
    const calls: string[] = [];
    const deps = {
      queue: { entries: () => entries, remove: vi.fn(async (ids: readonly string[]) => void calls.push(`remove:${ids.join(",")}`)) },
      pull: vi.fn(async () => void calls.push("pull")),
      state: () => state,
      save: vi.fn((collection: MoneyCollection, item: MoneyItem) => {
        const saved = item as BankAccount;
        state.bankAccounts = state.bankAccounts.map((current) => (current.id === saved.id ? saved : current));
        calls.push(`save:${saved.balance}`);
      }),
      saveLog: vi.fn((entry: Transaction) => void calls.push(`log:${entry.from}->${entry.to}`)),
      flush: vi.fn(async () => void calls.push("flush")),
      push: vi.fn(async () => void calls.push("push")),
      now: () => "2026-12-12T00:00:00.000Z",
    };
    return { deps, calls, state };
  }

  it("replays spends on the latest balance, overwrites set entries, then clears the queue", async () => {
    const { deps, calls } = setup(
      [pending("p1", { mode: "spent", delta: -100, from: 1000, to: 900 }), pending("p2", { mode: "set", to: 5000, from: 900 })],
      [account("a1", { balance: 2000 })]
    );
    await expect(syncPendingTransactions(deps)).resolves.toEqual({ synced: 2, skipped: 0 });
    expect(calls).toEqual(["pull", "save:1900", "log:2000->1900", "save:5000", "log:1900->5000", "flush", "remove:p1,p2", "push"]);
    expect(deps.saveLog.mock.calls[0][0]).toMatchObject({ id: "p1", syncedAt: "2026-12-12T00:00:00.000Z", device: "android" });
  });

  it("skips entries already logged or for deleted items", async () => {
    const { deps } = setup([pending("p1", { mode: "set", to: 1 }), pending("p2", { mode: "set", to: 2, target: { collection: "bankAccounts", id: "gone" } })], [account("a1", { balance: 0 })], [
      pending("p1", { mode: "set", to: 1 }),
    ]);
    await expect(syncPendingTransactions(deps)).resolves.toEqual({ synced: 0, skipped: 2 });
    expect(deps.save).not.toHaveBeenCalled();
    expect(deps.queue.remove).toHaveBeenCalledWith(["p1", "p2"]);
  });

  it("changes nothing when it can't reach the server first", async () => {
    const { deps } = setup([pending("p1", { mode: "set", to: 1 })], [account("a1", { balance: 0 })]);
    deps.pull.mockRejectedValueOnce(new Error("offline"));
    await expect(syncPendingTransactions(deps)).rejects.toThrow("offline");
    expect(deps.save).not.toHaveBeenCalled();
    expect(deps.queue.remove).not.toHaveBeenCalled();
  });

  it("does nothing without pending entries", async () => {
    const { deps } = setup([], []);
    await expect(syncPendingTransactions(deps)).resolves.toEqual({ synced: 0, skipped: 0 });
    expect(deps.pull).not.toHaveBeenCalled();
  });
});

describe("pending queue", () => {
  it("stores entries encrypted and reloads them", async () => {
    const vaultKey = await generateVaultKey();
    const storage = memoryStorage();
    const queue = createPendingQueue({ userId: "u1", vaultKey, storage });
    await queue.add(pending("p1", { mode: "set", to: 10 }));
    expect(JSON.stringify(storage.saved.get("u1"))).not.toContain("Salary");

    const reopened = createPendingQueue({ userId: "u1", vaultKey, storage });
    await reopened.load();
    expect(reopened.entries().map((entry) => entry.id)).toEqual(["p1"]);
    await reopened.remove(["p1"]);
    expect(reopened.entries()).toEqual([]);
  });

  it("refuses to overwrite saved entries it couldn't read", async () => {
    const storage = memoryStorage();
    await createPendingQueue({ userId: "u1", vaultKey: await generateVaultKey(), storage }).add(pending("p1", { to: 1 }));
    const before = storage.saved.get("u1");
    const other = createPendingQueue({ userId: "u1", vaultKey: await generateVaultKey(), storage });
    await expect(other.add(pending("p2", { to: 2 }))).rejects.toThrow();
    expect(storage.saved.get("u1")).toBe(before);
  });
});

describe("replayPending", () => {
  it("keeps the newer balance date when an older spend is replayed on top", () => {
    const base = account("a1", { balance: 900, balanceUpdatedOn: "2026-12-11T12:00:00.000Z" });
    expect(replayPending("bankAccounts", base, pending("p1", { mode: "spent", delta: -50 }), AT).item).toMatchObject({ balance: 850, balanceUpdatedOn: "2026-12-11T12:00:00.000Z" });
    expect(replayPending("bankAccounts", base, pending("p2", { mode: "set", to: 10 }), AT).item).toMatchObject({ balance: 10, balanceUpdatedOn: AT });
  });
});

describe("SMS history", () => {
  const record = { fingerprint: "abc", target: { type: "bank", id: "a1" }, at: Date.parse(AT), direction: "credit", amount: 250 } as const;

  it("updates the saved entry for a merged alert and skips one that didn't change", () => {
    const state = { bankAccounts: [account("a1")], creditCards: [], transactions: [] as Transaction[] };
    const [saved] = smsLogUpdates([record], state);
    const linked: Transaction = { ...saved, kind: "salary", idempotencyKey: "salary:r1:2026-12" };
    const next = { ...state, transactions: [linked] };
    expect(smsLogUpdates([record], next)).toEqual([]);
    expect(smsLogUpdates([{ ...record, balance: 750 }], next)).toEqual([{ ...linked, to: 750 }]);
  });

  it("finds a posting made by hand for the same money, once", () => {
    const posted: Transaction = {
      id: "salary:r1:2026-12",
      source: "manual",
      target: { collection: "bankAccounts", id: "a1" },
      title: "",
      at: AT,
      device: "web",
      direction: "credit",
      amount: 250,
      kind: "salary",
      idempotencyKey: "salary:r1:2026-12",
    };
    const card = { bankAccounts: [account("a1")], creditCards: [] };
    const fresh = { ...record, hint: "salary" as const };
    const match = (records: SmsRecord[], transactions: Transaction[]) => {
      const ids = new Set(transactions.map(({ id }) => id));
      const context = { postings: ledgerPostings(transactions, card), effects: {}, isUndone: (id: string) => ids.has(`${id}:undo`), rowOf: () => undefined };
      return matchPostings(records, context).map(({ postedId }) => postedId);
    };
    expect(match([fresh], [posted])).toEqual([posted.id]);
    expect(match([fresh, { ...fresh, fingerprint: "second" }], [posted])).toEqual([undefined, undefined]);
    expect(match([{ ...fresh, postedId: posted.id }, { ...fresh, fingerprint: "second" }], [posted])).toEqual([posted.id, undefined]);
    expect(match([{ ...fresh, amount: 300 }], [posted])).toEqual([undefined]);
    expect(match([{ ...fresh, postedId: posted.id }], [posted, { ...posted, id: `${posted.id}:undo`, undo: true }])).toEqual([undefined]);
  });
});

describe("smsTransaction", () => {
  it("logs an SMS record against its account", () => {
    const entry = smsTransaction(
      { fingerprint: "abc", target: { type: "bank", id: "a1" }, at: Date.parse(AT), direction: "debit", amount: 250, balance: 750, counterparty: "Cafe" },
      { bankAccounts: [account("a1")], creditCards: [] }
    );
    expect(entry).toEqual({
      id: "sms-abc",
      source: "sms",
      target: { collection: "bankAccounts", id: "a1" },
      title: "Salary ·· 5678",
      at: AT,
      device: "android",
      to: 750,
      amount: 250,
      direction: "debit",
      counterparty: "Cafe",
    });
    expect(smsTransaction({ fingerprint: "x", target: { type: "card", id: "missing" }, at: 0 }, { bankAccounts: [], creditCards: [] })).toBeNull();
  });
});
