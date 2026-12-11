import { describe, expect, it } from "vitest";
import { withOutstanding } from "@/lib/balances";
import { availableOf } from "@/lib/credit-cards";
import { pruneRecords, reconcile } from "@/lib/sms/reconcile";
import { account, creditCard } from "../relations/fixtures";
import { HOUR, MINUTE, NOW, record, state } from "./fixtures";

const iso = (at: number) => new Date(at).toISOString();
const bank = (extra = {}) => account("a1", { balance: 1000, balanceUpdatedOn: iso(NOW - HOUR), ...extra });
const card = (extra = {}) => creditCard("c1", undefined, { outstanding: 2000, balanceUpdatedOn: iso(NOW - HOUR), ...extra });
const onCard = { target: { type: "card", id: "c1" } as const };

const runBank = (item = bank(), s = state()) => reconcile({ bankAccounts: [item], creditCards: [] }, s);
const runCard = (item = card(), s = state()) => reconcile({ bankAccounts: [], creditCards: [item] }, s);

describe("bank accounts", () => {
  it("uses the newest stated balance", () => {
    const records = [record({ direction: "debit", amount: 50, balance: 700, at: NOW }), record({ direction: "debit", amount: 10, balance: 750, at: NOW - MINUTE })];
    expect(runBank(bank(), state({ records })).bankAccounts[0]).toMatchObject({ balance: 700, balanceUpdatedOn: iso(NOW) });
  });

  it("adds later transactions to the last known balance", () => {
    const records = [record({ direction: "debit", amount: 100.1 }), record({ direction: "credit", amount: 50.2, at: NOW + 1 }), record({ direction: "debit", amount: 999, at: NOW - 2 * HOUR })];
    expect(runBank(bank(), state({ records })).bankAccounts[0].balance).toBe(950.1);
  });

  it("never applies the same transactions twice", () => {
    const records = [record({ direction: "debit", amount: 100 })];
    const first = runBank(bank(), state({ records }));
    expect(runBank(first.bankAccounts[0], state({ records, derived: first.derived })).bankAccounts).toEqual([]);
    expect(runBank(first.bankAccounts[0], state({ records })).bankAccounts).toEqual([]);
  });

  it("still counts an older transaction that arrives late", () => {
    const records = [record({ direction: "debit", amount: 100 })];
    const first = runBank(bank(), state({ records }));
    const late = record({ direction: "debit", amount: 30, at: NOW - MINUTE });
    expect(runBank(first.bankAccounts[0], state({ records: [...records, late], derived: first.derived })).bankAccounts[0].balance).toBe(870);
  });

  it("keeps a newer manual edit", () => {
    const records = [record({ direction: "debit", amount: 100, balance: 400, at: NOW - 2 * HOUR })];
    expect(runBank(bank(), state({ records })).bankAccounts).toEqual([]);
  });

  it("makes no guess without a starting balance or when it would go negative", () => {
    const records = [record({ direction: "debit", amount: 5000 })];
    expect(runBank(bank({ balance: undefined, balanceUpdatedOn: undefined }), state({ records })).bankAccounts).toEqual([]);
    expect(runBank(bank({ balanceUpdatedOn: undefined }), state({ records })).bankAccounts).toEqual([]);
    expect(runBank(bank(), state({ records })).bankAccounts).toEqual([]);
  });
});

describe("credit cards", () => {
  it("adds spending and subtracts payments", () => {
    const records = [record({ ...onCard, direction: "debit", amount: 500 }), record({ ...onCard, direction: "credit", amount: 2000, at: NOW + 1 })];
    expect(runCard(card(), state({ records })).creditCards[0].outstanding).toBe(500);
  });

  it("does not guess when a payment is larger than the known outstanding", () => {
    const records = [record({ ...onCard, direction: "credit", amount: 9000 })];
    expect(runCard(card(), state({ records })).creditCards).toEqual([]);
  });

  it("keeps a known surplus up to date", () => {
    const records = [record({ ...onCard, direction: "debit", amount: 100 }), record({ ...onCard, direction: "credit", amount: 50, at: NOW + 1 })];
    expect(runCard(card({ outstanding: -600 }), state({ records })).creditCards[0].outstanding).toBe(-550);
  });

  it("uses stated outstanding and available credit", () => {
    const records = [record({ ...onCard, direction: "debit", amount: 500, outstanding: 2600, available: 80000 })];
    const [next] = runCard(card(), state({ records })).creditCards;
    expect(next).toMatchObject({ outstanding: 2600, availableCredit: 80000 });
    expect(availableOf(next)).toBe(80000);
  });

  it("drops available credit once a later transaction makes it stale", () => {
    const records = [record({ ...onCard, direction: "debit", amount: 500, available: 80000 }), record({ ...onCard, direction: "debit", amount: 10, at: NOW + 1 })];
    expect(runCard(card(), state({ records })).creditCards[0].availableCredit).toBeUndefined();
  });

  it("clears available credit on a manual edit", () => {
    const edited = withOutstanding(card({ availableCredit: 80000 }), 100);
    expect(edited.availableCredit).toBeUndefined();
    expect(availableOf(edited)).toBe(99900);
  });

  it("starts an untouched zero card from the first sync", () => {
    const records = [record({ ...onCard, direction: "debit", amount: 500 }), record({ ...onCard, direction: "debit", amount: 70, at: NOW - 2 * HOUR })];
    expect(runCard(card({ outstanding: 0, balanceUpdatedOn: undefined }), state({ records })).creditCards[0].outstanding).toBe(500);
  });
});

describe("pruneRecords", () => {
  it("folds old transactions into the anchor without changing the balance", () => {
    const records = [record({ direction: "debit", amount: 100, at: NOW - 10 * MINUTE }), record({ direction: "debit", amount: 40 })];
    const first = runBank(bank(), state({ records }));
    const pruned = pruneRecords(state({ records, derived: first.derived }), NOW - MINUTE);
    expect(pruned.records).toHaveLength(1);
    expect(runBank(first.bankAccounts[0], pruned).bankAccounts).toEqual([]);
    const more = { ...pruned, records: [...pruned.records, record({ direction: "debit", amount: 10, at: NOW + 1 })] };
    expect(runBank(first.bankAccounts[0], more).bankAccounts[0].balance).toBe(850);
  });
});
