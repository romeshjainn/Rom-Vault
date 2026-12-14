import { describe, expect, it } from "vitest";
import { planMoveOwed, pendingOwedEntries } from "@/lib/finance/move-owed";
import { undoIdOf } from "@/lib/finance/history";
import {
  planPfAdjustment,
  planPfContribution,
  planReceiveSalary,
  planSaveDebt,
  planSettleDebt,
  planTransfer,
  planUndo,
  type FinancePlan,
  type FinanceState,
  type PlanContext,
  type Receipt,
} from "@/lib/finance/plan";
import { getDebts, LEGACY_OWED_MIGRATION, nextSalary, pfSummary } from "@/lib/finance/selectors";
import { getFinancialSummary } from "@/lib/money";
import { MOVE_OWED_ID } from "@/lib/migrations/registry";
import type { Debt, Reminder, Transaction } from "@/lib/types";
import type { CommitSave } from "@/lib/vault-store-core";
import { account } from "../relations/fixtures";

const context = (day = "2026-12-01", device: PlanContext["device"] = "web"): PlanContext => ({ now: new Date(`${day}T15:00:00`), device });
const TODAY = "2026-12-01";
const uuid = "0f8fad5b-d9cb-469f-a165-70867728950e";

const salary: Reminder = {
  id: `reminder-${uuid}`,
  title: "Salary",
  date: TODAY,
  files: [],
  urls: [],
  notify: true,
  repeat: { every: "monthly", day: 1 },
  salary: { amount: 50000, accountId: "a1", pf: { employee: 1800, employer: 1800, holdingId: "pf1" } },
  createdAt: TODAY,
  updatedAt: TODAY,
};

const debt = (extra: Partial<Debt> = {}): Debt => ({ id: "d1", direction: "i-owe", counterparty: "Ravi", amount: 500, createdAt: TODAY, updatedAt: TODAY, ...extra });

const start = (extra: Partial<FinanceState> = {}): FinanceState => ({
  bankAccounts: [account("a1", { balance: 1000.1, balanceUpdatedOn: "2026-11-01T00:00:00.000Z" }), account("a2", { balance: 200 })],
  holdings: [
    { id: "pf1", kind: "pf", name: "EPF", amount: 10000 },
    { id: "cash", kind: "cash", name: "Cash", amount: 300 },
    { id: "fund", kind: "mutual-fund", name: "Fund", amount: 700 },
  ],
  transactions: [],
  reminders: [salary],
  debts: [debt()],
  ...extra,
});

function apply(state: FinanceState, saves: readonly CommitSave[]): FinanceState {
  const next = { ...state } as unknown as Record<string, { id: string }[]>;
  for (const { key, item } of saves) next[key] = next[key].some(({ id }) => id === item.id) ? next[key].map((old) => (old.id === item.id ? item : old)) : [...next[key], item];
  return next as unknown as FinanceState;
}

function done(plan: FinancePlan) {
  if (!plan.ok) throw new Error(plan.reason);
  return plan;
}

function run(state: FinanceState, plan: (state: FinanceState) => FinancePlan) {
  const result = done(plan(state));
  return { ...result, state: apply(state, result.saves) };
}

const undo = (state: FinanceState, receipt: Receipt, at = context()) => apply(state, planUndo(state, receipt, at));
const balance = (state: FinanceState, id = "a1") => state.bankAccounts.find((item) => item.id === id)?.balance;
const held = (state: FinanceState, id = "pf1") => state.holdings.find((item) => item.id === id)?.amount;
const total = (state: FinanceState) => getFinancialSummary({ ...state, creditCards: [], preferences: { maskByDefault: false, ...state.preferences } });
const receive =
  (input = {}, at = context()) =>
  (state: FinanceState) =>
    planReceiveSalary(state, { reminderId: salary.id, receivedOn: TODAY, amount: 50000.25, pf: { employee: 1800.1, employer: 1800.2 }, ...input }, at);

describe("salary", () => {
  it("credits only the net amount to the bank and PF only to the PF holding", () => {
    const before = start();
    const { state, saves } = run(before, receive());
    expect(balance(state)).toBe(51000.35);
    expect(held(state)).toBe(13600.3);
    expect(total(state).totalMoney - total(before).totalMoney).toBeCloseTo(53600.55, 5);
    expect(state.reminders[0].date).toBe("2027-01-01");
    expect(state.transactions.map(({ kind, amount }) => [kind, amount])).toEqual([
      ["salary", 50000.25],
      ["pf-contribution", 3600.3],
    ]);
    expect(saves.every(({ item }) => item.id.length <= 64)).toBe(true);
  });

  it("treats a second receipt in the same month as a duplicate, even after the reminder moved on", () => {
    const first = run(start(), receive()).state;
    const second = run(first, receive({ receivedOn: "2026-12-03" }, context("2026-12-03")));
    expect(second.duplicate).toBe(true);
    expect(second.saves).toEqual([]);
  });

  it("gives two offline devices the same transaction ids", () => {
    const ids = (plan: FinancePlan) => done(plan).saves.filter(({ key }) => key === "transactions").map(({ item }) => item.id);
    expect(ids(receive()(start()))).toEqual(ids(receive({ receivedOn: "2026-12-02" }, context("2026-12-02", "android"))(start())));
  });

  it("counts a salary paid just before the first as the next month's", () => {
    const november = run(start({ reminders: [{ ...salary, date: "2026-11-01" }] }), receive({ receivedOn: "2026-11-01", notIncluded: ["a1"] }));
    const december = run(november.state, receive({ receivedOn: "2026-11-30", notIncluded: ["a1"] }));
    expect(december.duplicate).toBe(false);
    expect(december.state.reminders[0].date).toBe("2027-01-01");
    expect(run(december.state, receive()).duplicate).toBe(true);
  });

  it("undo restores balances, PF and the reminder, keeps history and allows receiving again", () => {
    const before = start();
    const first = run(before, receive());
    const undone = undo(first.state, first.receipt);
    expect(undone.bankAccounts).toEqual(before.bankAccounts);
    expect(undone.holdings).toEqual(before.holdings);
    expect(undone.reminders[0].date).toBe(TODAY);
    expect(undone.transactions).toHaveLength(4);
    expect(planUndo(undone, first.receipt, context())).toEqual([]);
    expect(pfSummary(undone, "pf1")).toMatchObject({ employee: 0, employer: 0, contributions: [] });

    const again = run(undone, receive());
    expect(again.duplicate).toBe(false);
    expect(balance(again.state)).toBe(51000.35);
    expect(run(again.state, receive()).duplicate).toBe(true);
  });

  it("undo only takes back its own amount when the balance changed since", () => {
    const first = run(start(), receive({ pf: undefined }));
    const later = { ...first.state, bankAccounts: first.state.bankAccounts.map((item) => (item.id === "a1" ? { ...item, balance: 50900.35 } : item)) };
    expect(balance(undo(later, first.receipt))).toBe(900.1);
  });

  it("links a salary already counted from its SMS instead of crediting twice", () => {
    const sms: Transaction = {
      id: "sms-1",
      source: "sms",
      target: { collection: "bankAccounts", id: "a1" },
      title: "Salary",
      at: `${TODAY}T04:00:00.000Z`,
      device: "android",
      direction: "credit",
      amount: 50000.25,
    };
    const first = run(start({ transactions: [sms] }), receive({ sameAs: ["sms-1"] }));
    expect(balance(first.state)).toBe(1000.1);
    expect(held(first.state)).toBe(13600.3);
    expect(first.state.transactions.find(({ id }) => id === "sms-1")).toMatchObject({ source: "sms", kind: "salary" });
    expect(run(first.state, receive()).duplicate).toBe(true);
    expect(undo(first.state, first.receipt).transactions.find(({ id }) => id === "sms-1")).toEqual(sms);
  });

  it("refuses bad input with a reason", () => {
    const plans = [
      receive({ amount: 0 })(start()),
      receive({ amount: -5 })(start()),
      receive({ amount: Number.NaN })(start()),
      receive({ pf: { employee: -1 } })(start()),
      receive({ receivedOn: "2026-12-09" })(start()),
      receive()(start({ bankAccounts: [] })),
      receive()(start({ holdings: [] })),
      receive()(start({ reminders: [] })),
    ];
    for (const plan of plans) expect(plan).toEqual({ ok: false, reason: expect.stringMatching(/\w+ \w+.*\.$/) });
  });

  it("finds the next salary", () => {
    expect(nextSalary(start(), "2026-11-28")).toMatchObject({ dueOn: TODAY, daysLeft: 3, account: { id: "a1" }, config: { amount: 50000 } });
    expect(nextSalary(start({ bankAccounts: [] }), TODAY)?.account).toBeUndefined();
    expect(nextSalary(start({ reminders: [] }), TODAY)).toBeNull();
  });
});

describe("PF", () => {
  it("adds employee and employer parts once and reports them", () => {
    const add = (state: FinanceState) => planPfContribution(state, { holdingId: "pf1", on: TODAY, pf: { employee: 0.1, employer: 0.2 } }, context());
    const { state } = run(start(), add);
    expect(run(state, add).duplicate).toBe(true);
    expect(pfSummary(state, "pf1")).toMatchObject({ balance: 10000.3, employee: 0.1, employer: 0.2, contributions: [{ amount: 0.3 }], adjustments: [] });
    expect(balance(state)).toBe(1000.1);
  });

  it("adjusts to a balance, repeatedly, and undoes it", () => {
    const set = (value: number) => (state: FinanceState) => planPfAdjustment(state, { holdingId: "pf1", balance: value, on: TODAY }, context());
    const first = run(start(), set(9000));
    expect(run(first.state, set(9000)).duplicate).toBe(true);
    const second = run(first.state, set(12000));
    const third = run(second.state, set(9000));
    expect(held(third.state)).toBe(9000);
    expect(pfSummary(third.state, "pf1").adjustments).toHaveLength(3);
    expect(held(undo(third.state, third.receipt))).toBe(12000);
    expect(set(-1)(start())).toMatchObject({ ok: false });
  });

  it("only posts to PF holdings", () => {
    expect(planPfContribution(start(), { holdingId: "fund", on: TODAY, pf: { employee: 1 } }, context())).toMatchObject({ ok: false });
    expect(planPfContribution(start(), { holdingId: "pf1", on: TODAY, pf: { employee: 0 } }, context())).toMatchObject({ ok: false });
  });

  it("is in total money once, unless investments are excluded", () => {
    const state = start({ debts: [] });
    expect(total(state)).toMatchObject({ pf: 10000, totalMoney: 12200.1 });
    expect(getFinancialSummary({ ...state, creditCards: [], preferences: { maskByDefault: false, moneyExcluded: ["investments"] } })).toMatchObject({ pf: 10000, totalMoney: 1500.1 });
  });
});

describe("debts", () => {
  const settle =
    (amount: number, extra = {}) =>
    (state: FinanceState) =>
      planSettleDebt(state, { debtId: "d1", amount, on: TODAY, ...extra }, context());

  it("settles in parts, refuses overpaying and closes at zero", () => {
    const first = run(start(), settle(200.5, { accountId: "a1" }));
    expect(balance(first.state)).toBe(799.6);
    expect(first.state.debts[0]).toMatchObject({ amount: 299.5 });
    expect(total(first.state).personalDebts).toBe(299.5);
    expect(settle(299.51)(first.state)).toMatchObject({ ok: false, reason: expect.stringContaining("more than") });
    const last = run(first.state, settle(299.5, { accountId: "cash" }));
    expect(last.state.debts[0]).toMatchObject({ amount: 500, settledAt: expect.any(String) });
    expect(held(last.state, "cash")).toBe(0.5);
    expect(total(last.state).personalDebts).toBe(0);
    expect(settle(1)(last.state)).toMatchObject({ ok: false });
    expect(undo(last.state, last.receipt).debts[0]).toMatchObject({ amount: 299.5 });
    expect(undo(last.state, last.receipt).debts[0].settledAt).toBeUndefined();
  });

  it("keeps settling correctly after an earlier part was undone", () => {
    const first = run(start(), settle(100));
    const second = run(first.state, settle(100));
    const third = run(undo(second.state, first.receipt), settle(400));
    expect(third.duplicate).toBe(false);
    expect(third.state.debts[0]).toMatchObject({ amount: 500, settledAt: expect.any(String) });
  });

  it("credits money owed to me and never counts it in total money", () => {
    const before = start({ debts: [debt({ direction: "owed-to-me" })] });
    expect(total(before)).toMatchObject({ receivables: 500, personalDebts: 0, totalMoney: 12200.1 });
    const { state } = run(before, settle(500, { accountId: "a1" }));
    expect(balance(state)).toBe(1500.1);
    expect(total(state).receivables).toBe(0);
  });

  it("records a settlement without an account in history only", () => {
    const { state, receipt } = run(start(), settle(500));
    expect(balance(state)).toBe(1000.1);
    expect(state.transactions[0]).toMatchObject({ kind: "repay", direction: "debit", amount: 500, links: { debtId: "d1" } });
    const undone = undo(state, receipt);
    expect(undone.debts[0]).toMatchObject({ amount: 500 });
    expect(undone.transactions.map(({ id }) => id)).toContain(undoIdOf(state.transactions[0].id));
  });

  it("refuses a missing or short account and bad amounts", () => {
    const plans = [settle(100, { accountId: "gone" }), settle(300, { accountId: "a2" }), settle(100, { accountId: "fund" }), settle(0), settle(-1)];
    for (const plan of plans) expect(plan(start())).toMatchObject({ ok: false });
  });

  it("saves, refuses empty names and zero amounts, and puts an edit back", () => {
    const edited = run(start(), (state) => planSaveDebt(state, debt({ amount: 750 }), context()));
    expect(edited.state.debts[0].amount).toBe(750);
    expect(undo(edited.state, edited.receipt).debts[0].amount).toBe(500);
    expect(run(start(), (state) => planSaveDebt(state, debt(), context())).duplicate).toBe(true);
    expect(planSaveDebt(start(), debt({ amount: 0 }), context())).toMatchObject({ ok: false });
    expect(planSaveDebt(start(), debt({ counterparty: " " }), context())).toMatchObject({ ok: false });
  });
});

describe("legacy money owed", () => {
  const moneyOwed = [
    { id: "o1", name: "Asha", amount: 0.1 },
    { id: "d1", name: "Ravi", amount: 500 },
    { id: "o2", name: "Dev", amount: 0.2 },
  ];
  const legacy = start({ preferences: { moneyOwed } });

  it("never counts a moved entry twice", () => {
    expect(total(legacy).personalDebts).toBe(500.3);
    const moved = apply(legacy, planMoveOwed(legacy));
    expect(total(moved).personalDebts).toBe(500.3);
    expect(getDebts(moved)).toHaveLength(3);
    expect(planMoveOwed(moved)).toEqual([]);
    expect(moved.preferences?.moneyOwed).toEqual(moneyOwed);
  });

  it("doesn't bring back a debt deleted after the move", () => {
    expect(LEGACY_OWED_MIGRATION).toBe(MOVE_OWED_ID);
    const state = { ...legacy, debts: [], preferences: { moneyOwed, migrationsApplied: [{ id: MOVE_OWED_ID, appliedAt: TODAY }] } };
    expect(getDebts(state)).toEqual([]);
    expect(pendingOwedEntries(state)).toEqual([]);
  });

  it("settles an entry that hasn't been moved yet", () => {
    const { state } = run(legacy, (current) => planSettleDebt(current, { debtId: "o1", amount: 0.1, on: TODAY }, context()));
    expect(state.debts.find(({ id }) => id === "o1")?.settledAt).toBeTruthy();
    expect(total(state).personalDebts).toBe(500.2);
  });
});

describe("transfer", () => {
  const move =
    (extra = {}) =>
    (state: FinanceState) =>
      planTransfer(state, { fromAccountId: "a1", toAccountId: "a2", amount: 100.05, on: TODAY, ...extra }, context());

  it("moves money without changing the total, and undoes both sides", () => {
    const before = start();
    const first = run(before, move());
    expect([balance(first.state), balance(first.state, "a2")]).toEqual([900.05, 300.05]);
    expect(total(first.state).totalMoney).toBe(total(before).totalMoney);
    expect(undo(first.state, first.receipt).bankAccounts).toEqual(before.bankAccounts);
  });

  it("allows the same transfer again on the same day", () => {
    const second = run(run(start(), move()).state, move());
    expect(second.duplicate).toBe(false);
    expect(balance(second.state)).toBe(800);
    expect(new Set(second.state.transactions.map(({ id }) => id)).size).toBe(4);
  });

  it("keeps ids within the server limit for long account ids", () => {
    const a = `bank-${uuid}`;
    const b = `bank-${uuid.replace("0", "1")}`;
    const state = start({ bankAccounts: [account(a, { balance: 500 }), account(b, { balance: 0 })] });
    const { state: next, receipt } = run(state, move({ fromAccountId: a, toAccountId: b }));
    const ids = undo(next, receipt).transactions.map(({ id }) => id);
    expect(new Set(ids).size).toBe(4);
    expect(Math.max(...ids.map((id) => id.length))).toBeLessThanOrEqual(64);
  });

  it("refuses the same account, a missing account, PF and more than the balance", () => {
    for (const extra of [{ toAccountId: "a1" }, { toAccountId: "gone" }, { toAccountId: "pf1" }, { amount: 5000 }, { amount: 0 }]) expect(move(extra)(start())).toMatchObject({ ok: false });
  });
});
