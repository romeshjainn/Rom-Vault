import { describe, expect, it, vi } from "vitest";
import { withBankBalance, withOutstanding } from "@/lib/balances";
import { markStatementPaid, outstandingAfterPayment } from "@/lib/card-bills";
import { planSettleDebt, planUndo } from "@/lib/finance/plan";
import { answerQuestion } from "@/lib/sms/sync";
import { planMoneySave } from "@/lib/transactions/balance";
import type { CreditCard, Debt, Holding } from "@/lib/types";
import { creditCard } from "../relations/fixtures";
import { at, atm, credit, DAY, known, move, ravi, receive, repay, sms, spend, T, world, type State } from "./sms-world";

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

const NEXT = "2026-12-02";
const stated = (amount: string, date: number) => sms(`Avl bal in a/c XX5678 is Rs.${amount} as on 01-12-26 14:00.`, date);
const shyam: Debt = { ...ravi, id: "d2", counterparty: "Shyam" };
const repayShyam = (context = at("10:05"), extra = {}) => (state: State) => planSettleDebt(state, { debtId: "d2", amount: 500, on: DAY, accountId: "a1", ...extra }, context);
type World = ReturnType<typeof world>;

async function answerAll(w: World, yes: boolean, from = 30) {
  for (let turn = 0; w.ask() && turn < 5; turn++) {
    w.answer(yes);
    await w.sync(T(`19:${from + turn}`));
  }
}

function editBalance(w: World, time: string, change: { to: number } | { spent: number }, id = "q1") {
  const base = w.state().bankAccounts[0];
  const when = at(time).now.toISOString();
  const spent = "spent" in change;
  const to = spent ? base.balance! - change.spent : change.to;
  const plan = planMoneySave({
    collection: "bankAccounts",
    item: withBankBalance(base, to, when),
    base,
    shown: base,
    native: false,
    edit: spent ? { source: "manual", mode: "spent", delta: -change.spent } : { source: "manual", mode: "set" },
    id,
    at: when,
  });
  w.apply([
    { key: "bankAccounts", item: plan.save! },
    { key: "transactions", item: plan.entry! },
  ]);
}

describe("1: a bank balance that agrees with Vault", () => {
  it("keeps a salary and a move recorded the next day", async () => {
    for (const plan of [receive(50000, DAY, at("09:00", NEXT)), move("cash", 1000, at("09:00", NEXT))]) {
      const w = world();
      w.inbox.push(stated("10,000.00", T("14:00")));
      await w.sync(T("14:05"));
      w.post(plan);
      const recorded = w.balance();
      for (const time of ["09:05", "09:30", "15:00"]) await w.sync(T(time, NEXT));
      expect(w.balance()).toBe(recorded);
    }
  });

  it("keeps the day's spending too", async () => {
    const w = world();
    w.inbox.push(spend(500, T("10:30")));
    await w.sync(T("10:35"));
    w.inbox.push(stated("9,500.00", T("14:00")));
    await w.sync(T("14:05"));
    w.post(receive(50000, DAY, at("09:00", NEXT)));
    await w.sync(T("09:05", NEXT));
    expect(w.balance()).toBe(59500);
    w.forget();
    await w.sync(T("09:10", NEXT));
    expect(w.balance()).toBe(59500);
  });

  it("asks when the bank's balance may already include the salary", async () => {
    const w = world();
    w.inbox.push(stated("60,000.00", T("14:00")));
    await w.sync(T("14:05"));
    const asked = receive(50000, DAY, at("09:00", NEXT))(w.state());
    expect(asked).toMatchObject({ ok: false, statement: { accountId: "a1", balance: 60000 } });
    const other = receive(50000, DAY, at("09:00", NEXT), { notIncluded: ["a1"] })(w.state());
    expect(other.ok && other.saves.find(({ key }) => key === "bankAccounts")?.item).toMatchObject({ balance: 110000 });
    const { receipt } = w.post(receive(50000, DAY, at("09:00", NEXT), { included: ["a1"] }));
    expect(w.balance()).toBe(60000);
    expect(w.state().transactions.find(({ kind }) => kind === "salary")).toMatchObject({ amount: 50000 });
    await w.sync(T("09:05", NEXT));
    w.apply(planUndo(w.state(), receipt, at("09:06", NEXT)));
    await w.sync(T("09:10", NEXT));
    expect(w.balance()).toBe(60000);
  });

  it("asks about a balance set by hand after the payment's date", () => {
    const w = world();
    editBalance(w, "12:00", { to: 60000 });
    expect(receive(50000, DAY, at("13:00"))(w.state())).toMatchObject({ ok: false, statement: { balance: 60000 } });
  });

  it("asks about an earlier payment when the bank's balance syncs later", async () => {
    const w = world();
    w.post(receive(50000));
    w.inbox.push(stated("60,000.00", T("08:00")));
    await w.sync(T("11:00"));
    expect(w.ask()).toMatchObject({ kind: "balance" });
    w.answer(true);
    await w.sync(T("11:05"));
    expect([w.balance(), w.ask()]).toEqual([60000, undefined]);

    const apart = world();
    apart.post(receive(50000));
    apart.inbox.push(stated("60,000.00", T("08:00")));
    await apart.sync(T("11:00"));
    apart.answer(false);
    await apart.sync(T("11:05"));
    expect([apart.balance(), apart.ask()]).toEqual([110000, undefined]);
  });

  it("leaves a later statement alone when a payment it replaced is undone", async () => {
    const w = world();
    const { receipt } = w.post(repay());
    w.inbox.push(spend(100, T("11:00"), " Avl bal Rs 9,400.00"));
    await w.sync(T("11:05"));
    w.apply(planUndo(w.state(), receipt, at("11:06")));
    await w.sync(T("11:10"));
    expect(w.balance()).toBe(9400);
  });
});

describe("2: several payments of the same amount", () => {
  it("gives each message its own payment", async () => {
    for (const together of [true, false]) {
      const w = world({ debts: [ravi, shyam] });
      w.post(repay());
      w.post(repayShyam());
      w.inbox.push(spend(500, T("10:00")));
      if (!together) await w.sync(T("10:06"));
      w.inbox.push(spend(500, T("10:10")));
      await w.sync(T("10:20"));
      expect(new Set(w.sms()!.records.map(({ question }) => question)).size).toBe(2);
      await answerAll(w, true);
      expect([w.balance(), w.smsRows()]).toEqual([9000, 0]);
    }
  });

  it("offers the next payment after Different", async () => {
    const w = world({ debts: [ravi, shyam] });
    w.post(repay());
    w.post(repayShyam());
    w.inbox.push(spend(500, T("10:04")));
    await w.sync(T("10:20"));
    const first = w.ask()!.postingId;
    w.answer(false);
    await w.sync(T("10:30"));
    expect(w.ask()!.postingId).not.toBe(first);
    w.answer(true);
    await w.sync(T("10:40"));
    expect([w.balance(), w.ask()]).toEqual([9000, undefined]);
  });
});

describe("3 and 4: card bills", () => {
  const bill = { id: "b1", statementDate: "2026-11-20", dueDate: "2026-12-05", amount: 10000 };
  const card = () => creditCard("c1", undefined, { outstanding: 25000, balanceUpdatedOn: known, number: "5500000000004821", statements: [bill] });
  const payment = (date: number) => sms("We have received payment of Rs.10,000.00 and the same has been credited to your HDFC Credit Card ending with 4821.", date);
  const buy = (amount: number, time: string) => sms(`Rs.${amount}.00 spent on HDFC Bank Card x4821 at AMAZON on ${DAY}:${time}:00.`, T(time));

  function markPaid(w: World, time: string) {
    const base: CreditCard = w.state().creditCards[0];
    const when = at(time).now.toISOString();
    const item = withOutstanding(markStatementPaid(base, "b1", DAY), outstandingAfterPayment(base, 10000, w.state().transactions), when);
    const plan = planMoneySave({ collection: "creditCards", item, base, shown: base, native: false, id: `bill-${time}`, at: when });
    w.apply([{ key: "creditCards", item: plan.save! }, ...(plan.entry ? [{ key: "transactions" as const, item: plan.entry }] : [])]);
    return base;
  }

  it("doesn't deduct again when the amount owed was already lowered by hand", async () => {
    const w = world({ creditCards: [card()] });
    w.apply([{ key: "creditCards", item: withOutstanding(card(), 15000, at("09:00").now.toISOString()) }]);
    markPaid(w, "09:05");
    expect(w.outstanding()).toBe(15000);
    w.inbox.push(payment(T("09:30")));
    await w.sync(T("10:00"));
    expect(w.outstanding()).toBe(15000);
  });

  it("counts the payment message after a bill is added as already paid", async () => {
    const w = world({ creditCards: [{ ...card(), statements: [] }] });
    w.inbox.push(payment(T("09:00")));
    w.apply([{ key: "creditCards", item: { ...card(), statements: [{ ...bill, paidOn: DAY }] } }]);
    await w.sync(T("10:00"));
    expect(w.outstanding()).toBe(15000);
  });

  it("finds the payment when a spend was counted in the same sync", async () => {
    const w = world({ creditCards: [card()] });
    w.inbox.push(payment(T("08:00")), buy(500, "08:30"));
    await w.sync(T("09:00"));
    markPaid(w, "10:00");
    await w.sync(T("10:30"));
    expect(w.outstanding()).toBe(15500);
  });

  it("still counts an older spend that syncs after the bill is paid", async () => {
    const w = world({ creditCards: [card()] });
    markPaid(w, "10:00");
    w.inbox.push(buy(500, "08:00"), payment(T("10:05")));
    await w.sync(T("11:00"));
    expect(w.outstanding()).toBe(15500);
  });

  it("counts the payment message again when the bill is reopened", async () => {
    const w = world({ creditCards: [card()] });
    const before = markPaid(w, "10:00");
    w.inbox.push(payment(T("10:05")));
    await w.sync(T("11:00"));
    const base = w.state().creditCards[0];
    const when = at("11:05").now.toISOString();
    const plan = planMoneySave({ collection: "creditCards", item: before, base, shown: base, native: false, id: "reopen", at: when });
    w.apply([
      { key: "creditCards", item: plan.save! },
      { key: "transactions", item: plan.entry! },
    ]);
    await w.sync(T("11:10"));
    expect(w.outstanding()).toBe(15000);
  });
});

describe("5: ATM withdrawals", () => {
  it("aren't a move to a wallet or an investment", async () => {
    for (const kind of ["wallet", "stock"] as const) {
      const place: Holding = { id: "h1", kind, name: "Paytm", amount: 0 };
      const w = world({ holdings: [place] });
      w.post(move("h1", 2000));
      w.inbox.push(atm(2000, T("15:00")));
      await w.sync(T("15:05"));
      expect([w.balance(), w.smsRows()]).toEqual([6000, 1]);
    }
  });
});

describe("6 and 7: questions stay true", () => {
  it("closes a question when its payment is matched to another message", async () => {
    const w = world();
    w.post(move("a2", 300));
    w.inbox.push(spend(300, T("09:00")));
    await w.sync(T("10:05"));
    const asked = w.ask()!;
    const stale = w.sms()!;
    w.inbox.push(sms("HDFC Bank: Rs 300.00 debited from a/c **5678 to a/c XX1111 (UPI Ref No 633400001234).", T("10:06")));
    await w.sync(T("10:10"));
    expect([w.balance(), w.ask()]).toEqual([9400, undefined]);
    const taken = { ...stale, records: [...stale.records, w.sms()!.records.find(({ postedId }) => postedId)!] };
    expect(answerQuestion(taken, asked.fingerprint, true, asked.postingId).records[0].postedId).toBeUndefined();
  });

  it("closes a question when a form used its message", async () => {
    const w = world({ debts: [ravi, shyam] });
    w.post(repay());
    w.inbox.push(spend(500, T("18:00")));
    await w.sync(T("19:00"));
    const row = w.state().transactions.find(({ source }) => source === "sms")!;
    w.post(repayShyam(at("19:05"), { sameAs: [row.id] }));
    await w.sync(T("19:06"));
    expect([w.ask(), w.balance()]).toEqual([undefined, 9000]);
  });

  it("ignores an answer to a question that has moved on", async () => {
    const w = world();
    const { receipt } = w.post(repay());
    w.inbox.push(spend(500, T("10:01")));
    await w.sync(T("10:05"));
    const asked = w.ask()!;
    const open = w.sms()!;
    expect(answerQuestion(open, asked.fingerprint, true, "another")).toBe(open);
    w.apply(planUndo(w.state(), receipt, at("10:07")));
    await w.sync(T("10:08"));
    expect(answerQuestion(w.sms()!, asked.fingerprint, true, asked.postingId)).toBe(w.sms());
    expect([w.balance(), w.smsRows()]).toEqual([9500, 1]);
  });

  it("asks again after the SMS state is lost, and the answer still works", async () => {
    const w = world();
    w.post(repay());
    w.inbox.push(spend(500, T("10:01")));
    await w.sync(T("10:05"));
    w.forget();
    await w.sync(T("10:10"));
    expect([w.balance(), w.questions()]).toEqual([9000, 1]);
    w.answer(true);
    for (const time of ["10:15", "10:20"]) await w.sync(T(time));
    expect([w.balance(), w.smsRows()]).toEqual([9500, 0]);
  });
});

describe("decisions", () => {
  it("asks about an exact salary amount without salary, NEFT or IMPS wording", async () => {
    const w = world();
    w.post(receive(50000));
    w.inbox.push(credit(50000, T("10:30"), "from VPA someone@y"));
    await w.sync(T("11:00"));
    expect([w.balance(), w.questions()]).toEqual([110000, 1]);
    const sure = world();
    sure.post(receive(50000));
    sure.inbox.push(credit(50000, T("10:30"), "by IMPS"));
    await sure.sync(T("11:00"));
    expect([sure.balance(), sure.questions()]).toEqual([60000, 0]);
  });

  it("treats Spent as a change, so an older message still counts", async () => {
    const w = world();
    editBalance(w, "10:00", { spent: 200 });
    w.inbox.push(spend(500, T("08:00")));
    await w.sync(T("11:00"));
    expect(w.balance()).toBe(9300);
  });

  it("takes a message as the Spent entry until told otherwise", async () => {
    const run = async () => {
      const w = world();
      editBalance(w, "10:00", { spent: 200 });
      w.inbox.push(spend(200, T("09:58")));
      await w.sync(T("10:05"));
      expect([w.balance(), w.questions()]).toEqual([9800, 1]);
      return w;
    };
    const same = await run();
    same.answer(true);
    await same.sync(T("10:10"));
    expect([same.balance(), same.ask(), same.smsRows()]).toEqual([9800, undefined, 0]);
    const different = await run();
    different.answer(false);
    await different.sync(T("10:10"));
    expect([different.balance(), different.ask(), different.smsRows()]).toEqual([9600, undefined, 1]);
  });
});
