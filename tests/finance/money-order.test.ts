import { describe, expect, it } from "vitest";
import type { Holding, MoneyCategoryId, MoneyCountable } from "@/lib/types";
import { DEFAULT_MONEY_ORDER, getFinancialSummary, getMoneyCategoryTotals, moveMoneyCategory, resolveMoneyOrder } from "@/lib/money";
import { account, creditCard, debitCard } from "../relations/fixtures";
import { vaultState } from "../dashboard/fixtures";

const holding = (id: string, kind: Holding["kind"], amount: number): Holding => ({ id, kind, name: id, amount });

describe("resolveMoneyOrder", () => {
  it("returns the default order when nothing is saved", () => {
    expect(resolveMoneyOrder()).toEqual(DEFAULT_MONEY_ORDER);
    expect(resolveMoneyOrder(null)).toEqual(DEFAULT_MONEY_ORDER);
    expect(resolveMoneyOrder([])).toEqual(DEFAULT_MONEY_ORDER);
  });

  it("keeps a full saved order as is", () => {
    const saved: MoneyCategoryId[] = ["money-owed", "wallets", "bank-accounts", "pf-investments", "debit-cards", "credit-cards"];
    expect(resolveMoneyOrder(saved)).toEqual(saved);
  });

  it("drops unknown ids and duplicates", () => {
    expect(resolveMoneyOrder(["wallets", "bank", "wallets", "cards", "money-owed", "money-owed", ""])).toEqual([
      "wallets",
      "money-owed",
      "bank-accounts",
      "credit-cards",
      "debit-cards",
      "pf-investments",
    ]);
  });

  it("appends missing ids in default order after a partial list", () => {
    expect(resolveMoneyOrder(["pf-investments", "credit-cards"])).toEqual(["pf-investments", "credit-cards", "bank-accounts", "wallets", "debit-cards", "money-owed"]);
  });

  it("returns a new array that does not alias the default", () => {
    const order = resolveMoneyOrder();
    order.reverse();
    expect(DEFAULT_MONEY_ORDER[0]).toBe("bank-accounts");
  });
});

describe("moveMoneyCategory", () => {
  const order = resolveMoneyOrder();

  it("moves a category to the given index without mutating the input", () => {
    expect(moveMoneyCategory(order, "wallets", 0)).toEqual(["wallets", "bank-accounts", "credit-cards", "debit-cards", "pf-investments", "money-owed"]);
    expect(moveMoneyCategory(order, "bank-accounts", 2)).toEqual(["credit-cards", "wallets", "bank-accounts", "debit-cards", "pf-investments", "money-owed"]);
    expect(order).toEqual(DEFAULT_MONEY_ORDER);
  });

  it("clamps indexes below zero and past the end", () => {
    expect(moveMoneyCategory(order, "money-owed", -5)[0]).toBe("money-owed");
    expect(moveMoneyCategory(order, "bank-accounts", 99).at(-1)).toBe("bank-accounts");
    expect(moveMoneyCategory(order, "bank-accounts", 5).at(-1)).toBe("bank-accounts");
    expect(moveMoneyCategory(order, "wallets", Number.NaN)[0]).toBe("wallets");
  });

  it("returns an equal new array when the move is a no-op", () => {
    const moved = moveMoneyCategory(order, "wallets", 2);
    expect(moved).toEqual(order);
    expect(moved).not.toBe(order);
    const partial: MoneyCategoryId[] = ["wallets"];
    expect(moveMoneyCategory(partial, "money-owed", 0)).toEqual(["wallets"]);
  });
});

describe("getMoneyCategoryTotals", () => {
  const state = vaultState(
    {
      bankAccounts: [account("a1", { balance: 1000.1 }), account("a2", { balance: 200.2 }), account("a3", { balance: undefined })],
      creditCards: [creditCard("c1", undefined, { outstanding: 1051.55 }), creditCard("c2", undefined, { outstanding: -20 })],
      debitCards: [debitCard("d1", "a1"), debitCard("d2", "a2")],
    },
    {
      holdings: [holding("paytm", "wallet", 50.5), holding("cash", "cash", 300), holding("fund", "mutual-fund", 5000), holding("share", "stock", 2500.75)],
      preferences: { maskByDefault: false, moneyOwed: [{ id: "o1", name: "Ravi", amount: 400.25 }, { id: "o2", name: "Asha", amount: 99.75 }] },
    }
  );

  it("maps every category to its financial summary figure", () => {
    const summary = getFinancialSummary(state);
    const totals = getMoneyCategoryTotals(state);
    expect(totals).toEqual({
      "bank-accounts": { total: summary.byCategory.bank, count: 3 },
      "credit-cards": { total: summary.cardLiabilities, count: 2 },
      "debit-cards": { total: null, count: 2 },
      wallets: { total: 350.5, count: 2 },
      "pf-investments": { total: summary.byCategory.investments, count: 2 },
      "money-owed": { total: summary.personalDebts, count: 2 },
    });
    expect(totals["bank-accounts"].total).toBe(1200.3);
    expect(totals["credit-cards"].total).toBe(1051.55);
    expect(totals["pf-investments"].total).toBe(7500.75);
    expect(totals["money-owed"].total).toBe(500);
  });

  it("covers every id in the default order", () => {
    expect(Object.keys(getMoneyCategoryTotals(state)).sort()).toEqual([...DEFAULT_MONEY_ORDER].sort());
  });

  it("sums in paise without floating point drift", () => {
    const paise = vaultState(
      { bankAccounts: [account("a1", { balance: 0.1 }), account("a2", { balance: 0.2 })], creditCards: [creditCard("c1", undefined, { outstanding: 0.1 }), creditCard("c2", undefined, { outstanding: 0.2 })] },
      {
        holdings: [holding("w", "wallet", 0.1), holding("cash", "cash", 0.2), holding("f", "mutual-fund", 0.1), holding("s", "stock", 0.2)],
        preferences: { maskByDefault: false, moneyOwed: [{ id: "o1", name: "A", amount: 0.1 }, { id: "o2", name: "B", amount: 0.2 }] },
      }
    );
    const totals = getMoneyCategoryTotals(paise);
    expect(totals["bank-accounts"].total).toBe(0.3);
    expect(totals["credit-cards"].total).toBe(0.3);
    expect(totals.wallets.total).toBe(0.3);
    expect(totals["pf-investments"].total).toBe(0.3);
    expect(totals["money-owed"].total).toBe(0.3);
  });

  it("still reports excluded categories while total money leaves them out", () => {
    const moneyExcluded: MoneyCountable[] = ["investments", "cash", "wallets"];
    const excluded = { ...state, preferences: { ...state.preferences, moneyExcluded } };
    const totals = getMoneyCategoryTotals(excluded);
    expect(totals.wallets.total).toBe(350.5);
    expect(totals["pf-investments"].total).toBe(7500.75);
    expect(getFinancialSummary(excluded).totalMoney).toBe(1200.3);
  });

  it("works without debit cards on the state and for an empty vault", () => {
    const withoutDebit: Omit<ReturnType<typeof vaultState>, "debitCards"> & { debitCards?: undefined } = { ...vaultState(), debitCards: undefined };
    expect(getMoneyCategoryTotals(withoutDebit)["debit-cards"]).toEqual({ total: null, count: 0 });
    expect(getMoneyCategoryTotals(vaultState())).toEqual({
      "bank-accounts": { total: 0, count: 0 },
      "credit-cards": { total: 0, count: 0 },
      "debit-cards": { total: null, count: 0 },
      wallets: { total: 0, count: 0 },
      "pf-investments": { total: 0, count: 0 },
      "money-owed": { total: 0, count: 0 },
    });
  });
});
