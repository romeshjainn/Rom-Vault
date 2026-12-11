import { describe, expect, it } from "vitest";
import type { Holding } from "@/lib/types";
import { BALANCE_HISTORY_LIMIT, withBankBalance, withHoldingAmount, withOutstanding } from "@/lib/balances";
import { CASH_ID, balancePercent, canMove, getMoneySummary, getMoveSources, getMoveTargets, sumMoney } from "@/lib/money";
import { getCounts, totalItems } from "@/lib/selectors";
import { account, creditCard } from "../relations/fixtures";
import { vaultState } from "../dashboard/fixtures";

const holding = (id: string, kind: Holding["kind"], amount: number): Holding => ({ id, kind, name: id, amount });

const state = vaultState(
  { bankAccounts: [account("a1", { balance: 1000.1 }), account("a2", { balance: 200.2 }), account("a3", { balance: undefined })], creditCards: [creditCard("c1", undefined, { outstanding: 1051.55 })] },
  {
    holdings: [
      holding("paytm", "wallet", 50.5),
      holding(CASH_ID, "cash", 300),
      holding("fund", "mutual-fund", 5000),
      holding("share", "stock", 2500.75),
    ],
  }
);

describe("money totals", () => {
  it("gives the share left after dues", () => {
    expect(balancePercent({ total: 1000, net: 750 })).toBe(75);
    expect(balancePercent({ total: 1000, net: 999 })).toBe(99);
    expect(balancePercent({ total: 1000, net: -500 })).toBe(-50);
    expect(balancePercent({ total: 0, net: -500 })).toBeUndefined();
  });

  it("totals each category and everything together", () => {
    const { categories, total, outstanding, net } = getMoneySummary(state);
    expect(Object.fromEntries(categories.map((category) => [category.id, category.total]))).toEqual({
      bank: 1200.3,
      wallets: 50.5,
      cash: 300,
      investments: 7500.75,
      cards: 1051.55,
    });
    expect(total).toBe(9051.55);
    expect(outstanding).toBe(1051.55);
    expect(net).toBe(8000);
  });

  it("keeps a card surplus out of what you owe but counts it as money you have", () => {
    const withSurplus = vaultState({
      bankAccounts: [account("a1", { balance: 1000 })],
      creditCards: [creditCard("c1", undefined, { outstanding: 600 }), creditCard("c2", undefined, { outstanding: -250.5 })],
    });
    const summary = getMoneySummary(withSurplus);
    expect(summary.categories.find((category) => category.id === "cards")!.total).toBe(600);
    expect(summary).toMatchObject({ total: 1000, outstanding: 600, surplus: 250.5, net: 650.5 });
  });

  it("is zero for an empty vault", () => {
    expect(getMoneySummary(vaultState())).toMatchObject({ total: 0, outstanding: 0, net: 0, count: 0, hasCards: false });
  });

  it("adds paise without floating point drift", () => {
    expect(sumMoney([0.1, 0.2])).toBe(0.3);
    expect(sumMoney(Array.from({ length: 1000 }, () => 0.01))).toBe(10);
  });

  it("counts every item exactly once", () => {
    const ids = getMoneySummary(state).categories.flatMap((category) => category.entries.map((entry) => entry.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(8);
  });

  it("counts holdings as items and leaves the overview uncounted", () => {
    expect(totalItems(state)).toBe(8);
    expect(getCounts(state)["/money"]).toBeUndefined();
  });
});

describe("moving money", () => {
  it("offers only sources with money, and cash as a destination before any is added", () => {
    const noCash = { ...state, holdings: [holding("empty", "wallet", 0)] };
    expect(getMoveSources(noCash).map((entry) => entry.id)).toEqual(["a1", "a2"]);
    expect(getMoveTargets(noCash).map((entry) => entry.id)).toEqual(["a1", "a2", "a3", "empty", CASH_ID]);
    expect(getMoveTargets(state).filter((entry) => entry.id === CASH_ID)).toHaveLength(1);
  });

  it("never allows more than the source has", () => {
    const cash = getMoveTargets(state).find((entry) => entry.id === CASH_ID)!;
    expect(canMove(cash, 300)).toBe(true);
    expect(canMove(cash, 300.01)).toBe(false);
    expect(canMove(cash, 0)).toBe(false);
  });
});

describe("balance updates", () => {
  const at = "2026-12-01T10:00:00.000Z";

  it("makes the new balance the truth and remembers the previous one", () => {
    const next = withBankBalance(account("a1", { balance: 100 }), 250.5, at);
    expect(next).toMatchObject({ balance: 250.5, balanceUpdatedOn: at, balanceHistory: [{ from: 100, to: 250.5, at }] });
    expect(withHoldingAmount(holding("h", "stock", 10), 20, at)).toMatchObject({ amount: 20, balanceUpdatedOn: at });
  });

  it("leaves an unchanged balance alone and starts without history on the first one", () => {
    const same = account("a1", { balance: 100 });
    expect(withBankBalance(same, 100, at)).toBe(same);
    expect(withBankBalance(account("a1", { balance: undefined }), 100, at)).toMatchObject({ balance: 100, balanceHistory: [] });
  });

  it("keeps minimum due within the new outstanding", () => {
    expect(withOutstanding(creditCard("c1", undefined, { outstanding: 500, minimumDue: 300 }), 100, at)).toMatchObject({ outstanding: 100, minimumDue: 100 });
  });

  it("caps the history", () => {
    let item = holding("h", "wallet", 0);
    for (let amount = 1; amount <= BALANCE_HISTORY_LIMIT + 5; amount++) item = withHoldingAmount(item, amount, at);
    expect(item.balanceHistory).toHaveLength(BALANCE_HISTORY_LIMIT);
    expect(item.balanceHistory![0]).toMatchObject({ from: BALANCE_HISTORY_LIMIT + 4, to: BALANCE_HISTORY_LIMIT + 5 });
  });
});
