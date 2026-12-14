import { describe, expect, it, vi } from "vitest";
import { withBankBalance, withOutstanding } from "@/lib/balances";
import { markStatementPaid, outstandingAfterPayment } from "@/lib/card-bills";
import { planUndo } from "@/lib/finance/plan";
import { likelySalaryCredit } from "@/lib/finance/selectors";
import type { CreditCard } from "@/lib/types";
import { account, creditCard } from "../relations/fixtures";
import { at, atm, credit, DAY, known, move, receive, repay, salary, sms, spend, T, world } from "./sms-world";

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

describe("2: a posting is a change, not a statement of the balance", () => {
  it("still counts an older SMS that syncs after a salary was marked on the web", async () => {
    const w = world();
    w.post(receive(50000));
    w.inbox.push(spend(500, T("08:00")));
    await w.sync(T("11:00"));
    expect(w.balance()).toBe(59500);
    for (const time of ["11:30", "12:30", "15:00"]) await w.sync(T(time));
    expect(w.balance()).toBe(59500);
  });

  it("gives the same balance in the other order, after a late message and after losing the SMS state", async () => {
    const w = world();
    w.inbox.push(spend(500, T("08:00")));
    await w.sync(T("09:00"));
    w.post(receive(50000));
    await w.sync(T("10:30"));
    expect(w.balance()).toBe(59500);
    w.inbox.push(spend(100, T("09:50")));
    w.inbox.push(spend(40, T("07:55")));
    await w.sync(T("10:40"));
    expect(w.balance()).toBe(59400);
    w.forget();
    await w.sync(T("10:50"));
    expect(w.balance()).toBe(59400);
  });

  it("counts a message older than the last synced one, once", async () => {
    const w = world();
    w.inbox.push(spend(500, T("08:00")));
    await w.sync(T("08:30"));
    w.post(receive(50000, DAY, at("08:40")));
    w.inbox.push(spend(40, T("07:45")));
    await w.sync(T("08:41"));
    expect(w.balance()).toBe(59460);
    await w.sync(T("08:50"));
    expect(w.balance()).toBe(59460);
  });

  it("adds a posting to an earlier stated balance but not to a later one", async () => {
    const before = world();
    before.post(receive(50000));
    before.inbox.push(spend(500, T("08:00"), " Avl bal Rs 9,400.00"));
    await before.sync(T("11:00"));
    expect(before.balance()).toBe(59400);
    await before.sync(T("11:30"));
    expect(before.balance()).toBe(59400);

    const after = world();
    after.post(receive(50000));
    after.inbox.push(spend(500, T("10:30"), " Avl bal Rs 59,300.00"));
    await after.sync(T("11:00"));
    expect(after.balance()).toBe(59300);
  });

  it("keeps a manual balance edit as the newest word", async () => {
    const w = world();
    w.post(receive(50000));
    w.apply([{ key: "bankAccounts", item: withBankBalance(w.state().bankAccounts[0], 58000, at("10:30").now.toISOString()) }]);
    w.inbox.push(spend(500, T("08:00")), spend(70, T("10:45")));
    await w.sync(T("11:00"));
    expect(w.balance()).toBe(57930);
  });

  it("undo leaves unsynced messages to be counted", async () => {
    const w = world();
    const { receipt } = w.post(receive(50000));
    w.apply(planUndo(w.state(), receipt, at("10:05")));
    w.inbox.push(spend(500, T("08:00")));
    await w.sync(T("11:00"));
    expect(w.balance()).toBe(9500);
  });

  it("counts the bank message again when the posting it was linked to is undone", async () => {
    const w = world();
    const { receipt } = w.post(move("cash", 2000));
    w.inbox.push(atm(2000, T("10:01")));
    await w.sync(T("10:05"));
    expect([w.balance(), w.smsRows()]).toEqual([8000, 0]);
    w.apply(planUndo(w.state(), receipt, at("10:10")));
    await w.sync(T("10:15"));
    expect([w.balance(), w.smsRows(), w.cash()]).toEqual([8000, 1, 0]);
    await w.sync(T("10:20"));
    expect(w.balance()).toBe(8000);
  });

  it("keeps a message linked when its posting is only missing, not undone", async () => {
    const w = world();
    w.post(move("cash", 2000));
    w.inbox.push(atm(2000, T("10:01")));
    await w.sync(T("10:05"));
    const rows = w.state().transactions;
    w.setTransactions([]);
    await w.sync(T("10:10"));
    w.setTransactions(rows);
    await w.sync(T("10:15"));
    expect([w.balance(), w.smsRows()]).toEqual([8000, 0]);
  });
});

describe("3: cash withdrawals", () => {
  it("counts a move to cash and its ATM message once", async () => {
    const w = world();
    w.post(move("cash", 2000));
    w.inbox.push(atm(2000, T("10:01")));
    await w.sync(T("10:05"));
    expect([w.balance(), w.cash(), w.questions()]).toEqual([8000, 2000, 0]);
  });

  it("creates the cash entry on the first move", () => {
    const w = world({ holdings: [] });
    w.post(move("cash", 2000));
    expect(w.state().holdings).toMatchObject([{ id: "cash", kind: "cash", name: "Cash", amount: 2000 }]);
  });

  it("asks when the ATM message is already counted, then moves only the cash side", async () => {
    const w = world();
    w.inbox.push(atm(2000, T("09:50")));
    await w.sync(T("09:55"));
    const asked = move("cash", 2000)(w.state());
    expect(asked).toMatchObject({ ok: false, match: { amount: 2000, source: "sms" } });
    w.post(move("cash", 2000, at("10:00"), { sameAs: [asked.ok ? "" : asked.match?.id] }));
    expect([w.balance(), w.cash()]).toEqual([8000, 2000]);
  });

  it("counts a card payment once, whichever of the bill and its message comes first", async () => {
    const bill = { id: "b1", statementDate: "2026-11-20", dueDate: "2026-12-05", amount: 5000 };
    const card = creditCard("c1", undefined, { outstanding: 12000, balanceUpdatedOn: known, number: "5500000000004821", statements: [bill] });
    const payment = (date: number) => sms("We have received payment of Rs.5,000.00 and the same has been credited to your HDFC Credit Card ending with 4821.", date);
    const pay = (current: CreditCard, time: string) => withOutstanding(markStatementPaid(current, "b1", DAY), outstandingAfterPayment(current, 5000), at(time).now.toISOString());

    const billFirst = world({ creditCards: [card] });
    billFirst.apply([{ key: "creditCards", item: pay(card, "10:00") }]);
    billFirst.inbox.push(payment(T("10:30")));
    await billFirst.sync(T("11:00"));
    expect(billFirst.state().creditCards[0].outstanding).toBe(7000);

    const smsFirst = world({ creditCards: [card] });
    smsFirst.inbox.push(payment(T("09:00")));
    await smsFirst.sync(T("09:10"));
    expect(smsFirst.state().creditCards[0].outstanding).toBe(7000);
    expect(pay(smsFirst.state().creditCards[0], "10:00").outstanding).toBe(7000);
  });
});

describe("4: unrelated payments of the same amount", () => {
  it("asks instead of absorbing a message that came first", async () => {
    const w = world();
    w.inbox.push(spend(500, T("08:00")));
    await w.sync(T("09:00"));
    const asked = repay()(w.state());
    expect(asked).toMatchObject({ ok: false, reason: expect.stringContaining("same payment"), match: { amount: 500 } });
    const id = asked.ok ? "" : asked.match!.id;

    const different = repay(at("10:00"), { notSame: [id] })(w.state());
    expect(different.ok && different.saves.find(({ key }) => key === "bankAccounts")?.item).toMatchObject({ balance: 9000 });
    const same = repay(at("10:00"), { sameAs: [id] })(w.state());
    expect(same.ok && same.saves.map(({ key }) => key)).toEqual(["transactions", "debts"]);
  });

  it("counts a later message separately and keeps a question until it's answered", async () => {
    const w = world();
    w.post(repay());
    w.inbox.push(spend(500, T("18:00")));
    await w.sync(T("19:00"));
    expect([w.balance(), w.questions(), w.smsRows()]).toEqual([9000, 1, 1]);
    w.answer(true);
    await w.sync(T("19:05"));
    expect([w.balance(), w.questions(), w.smsRows()]).toEqual([9500, 0, 0]);
    await w.sync(T("19:30"));
    expect(w.balance()).toBe(9500);
  });

  it("keeps both when the answer is different, and never asks again", async () => {
    const w = world();
    w.post(repay());
    w.inbox.push(spend(500, T("18:00")));
    await w.sync(T("19:00"));
    w.answer(false);
    await w.sync(T("19:05"));
    expect([w.balance(), w.questions(), w.smsRows()]).toEqual([9000, 0, 1]);
  });

  it("links a transfer without asking when the message names the other account", async () => {
    const w = world();
    w.post(move("a2", 300));
    w.inbox.push(sms("HDFC Bank: Rs 300.00 debited from a/c **5678 to a/c XX1111 (UPI Ref No 633400001234).", T("10:01")));
    await w.sync(T("10:05"));
    expect([w.balance(), w.balance("a2"), w.questions()]).toEqual([9700, 10300, 0]);
  });
});

describe("5: a salary that is a few rupees off", () => {
  it("offers the likely credit and doesn't credit it twice", async () => {
    const w = world();
    w.inbox.push(credit(50250, T("08:00")));
    await w.sync(T("09:00"));
    const found = likelySalaryCredit(w.state(), { accountId: "a1", amount: 50000, dueOn: DAY, today: DAY });
    expect(found).toMatchObject({ amount: 50250 });
    expect(receive(50000)(w.state())).toMatchObject({ ok: false, match: { id: found?.id } });
    w.post(receive(50250, DAY, at("10:00"), { sameAs: [found!.id] }));
    expect(w.balance()).toBe(60250);
    expect(w.post(receive(50000)).duplicate).toBe(true);
  });

  it("takes the bank's amount when its salary message comes later", async () => {
    const w = world();
    w.post(receive(50000));
    w.inbox.push(credit(50250, T("09:30"), "towards SALARY"));
    await w.sync(T("11:00"));
    expect([w.balance(), w.questions()]).toEqual([60250, 0]);
    await w.sync(T("11:30"));
    expect(w.balance()).toBe(60250);
  });

  it("doesn't offer unrelated or used credits", async () => {
    const w = world();
    w.inbox.push(credit(5000, T("08:00")));
    await w.sync(T("09:00"));
    expect(likelySalaryCredit(w.state(), { accountId: "a1", amount: 50000, dueOn: DAY, today: DAY })).toBeUndefined();
  });
});

describe("6: the salary month follows the unpaid due date", () => {
  const month = (w: ReturnType<typeof world>) => w.state().transactions.flatMap(({ kind, idempotencyKey }) => (kind === "salary" ? idempotencyKey!.slice(-7) : [])).sort();
  const on = (date: string, day: number) => world({ reminders: [{ ...salary, date, repeat: { every: "monthly", day } }] });

  it("records a salary that comes more than a week early", () => {
    const w = on("2026-09-30", 31);
    w.post(receive(50000, "2026-09-30", at("10:00", "2026-09-30"), { notIncluded: ["a1"] }));
    expect(w.state().reminders[0].date).toBe("2026-10-31");
    expect(w.post(receive(50000, "2026-10-23", at("10:00", "2026-10-23"), { notIncluded: ["a1"] })).duplicate).toBe(false);
    expect(month(w)).toEqual(["2026-09", "2026-10"]);
    expect(w.state().reminders[0].date).toBe("2026-11-30");
  });

  it("records a very late salary for its own month", () => {
    const w = on("2026-11-30", 30);
    w.post(receive(50000, "2026-12-25", at("10:00", "2026-12-25")));
    expect(month(w)).toEqual(["2026-11"]);
    expect(w.state().reminders[0].date).toBe("2026-12-30");
  });

  it("stays a no-op when recorded twice, early, late or from a stale screen", () => {
    const w = on("2026-11-30", 30);
    w.post(receive(50000, "2026-12-25", at("10:00", "2026-12-25")));
    expect(w.post(receive(50000, "2026-12-25", at("10:01", "2026-12-25"))).duplicate).toBe(true);
    expect(w.post(receive(50000, "2026-12-26", at("10:01", "2026-12-26"), { dueOn: "2026-11-30" })).duplicate).toBe(true);
    expect(w.post(receive(50000, "2026-12-25", at("10:02", "2026-12-25"), { dueOn: "2026-12-30" })).duplicate).toBe(false);

    const normal = world();
    normal.post(receive(50000));
    expect(normal.post(receive(50000, "2026-12-03", at("10:00", "2026-12-03"))).duplicate).toBe(true);
    expect(normal.state().reminders[0].date).toBe("2027-01-01");
  });
});

describe("8: an unknown balance", () => {
  it("stays unknown and the salary is still in history", async () => {
    const w = world({ bankAccounts: [account("a1")] });
    const { receipt } = w.post(receive(50000));
    expect(w.balance()).toBeUndefined();
    expect(w.state().transactions).toMatchObject([{ kind: "salary", amount: 50000 }]);
    expect(w.state().transactions[0]).not.toHaveProperty("to");
    w.apply(planUndo(w.state(), receipt, at("10:05")));
    expect(w.balance()).toBeUndefined();
  });
});
