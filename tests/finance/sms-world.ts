import { planReceiveSalary, planSettleDebt, planTransfer, type FinancePlan, type FinanceState, type PlanContext } from "@/lib/finance/plan";
import { postingUpdates } from "@/lib/finance/ledger";
import { SMS_SYNC } from "@/lib/sms/config";
import { nextQuestion } from "@/lib/sms/questions";
import { answerQuestion, runSmsSync } from "@/lib/sms/sync";
import type { SmsMessage, SmsState } from "@/lib/sms/types";
import type { CreditCard, Debt, Reminder } from "@/lib/types";
import type { CommitSave } from "@/lib/vault-store-core";
import { smsLogUpdates } from "@/components/money/sms-sync-provider";
import { account } from "../relations/fixtures";

export const DAY = "2026-12-01";
export const T = (time: string, day = DAY) => Date.parse(`${day}T${time}:00+05:30`);
export const at = (time: string, day = DAY): PlanContext => ({ now: new Date(T(time, day)), device: "web" });

export const sms = (body: string, date: number): SmsMessage => ({ address: "VM-HDFCBK", body, date });
export const spend = (amount: number, date: number, stated = "") => sms(`HDFC Bank: Rs ${amount}.00 debited from a/c **5678 to VPA shop@y (UPI Ref No ${date}).${stated}`, date);
export const credit = (amount: number, date: number, words = "by NEFT") => sms(`Rs.${amount}.00 credited to a/c XX5678 ${words}.`, date);
export const atm = (amount: number, date: number) => sms(`Rs.${amount}.00 withdrawn from a/c XX5678 at MAIN ROAD ATM.`, date);

export const salary: Reminder = {
  id: "r1",
  title: "Salary",
  date: DAY,
  files: [],
  urls: [],
  notify: true,
  repeat: { every: "monthly", day: 1 },
  salary: { amount: 50000, accountId: "a1" },
  createdAt: DAY,
  updatedAt: DAY,
};
export const ravi: Debt = { id: "d1", direction: "i-owe", counterparty: "Ravi", amount: 500, createdAt: DAY, updatedAt: DAY };
export const known = new Date(T("00:00", "2026-11-30")).toISOString();

export type State = FinanceState & { creditCards: CreditCard[] };

export function world(extra: Partial<State> = {}) {
  let state: State = {
    bankAccounts: [
      account("a1", { balance: 10000, balanceUpdatedOn: known }),
      account("a2", { balance: 10000, balanceUpdatedOn: known, bank: "icici", accountNumber: "999900001111" }),
    ],
    holdings: [{ id: "cash", kind: "cash", name: "Cash", amount: 0 }],
    creditCards: [],
    transactions: [],
    reminders: [salary],
    debts: [ravi],
    ...extra,
  };
  let saved: SmsState | null = null;
  const inbox: SmsMessage[] = [];
  const apply = (saves: readonly CommitSave[]) => {
    const next = { ...state } as unknown as Record<string, { id: string }[]>;
    for (const { key, item } of saves) next[key] = [...next[key].filter(({ id }) => id !== item.id), item].sort((a, b) => a.id.localeCompare(b.id));
    state = next as unknown as State;
  };
  const drop = (fingerprints: readonly string[]) => {
    const ids = new Set(fingerprints.map((fingerprint) => `sms-${fingerprint}`));
    state = { ...state, transactions: state.transactions.filter(({ id }) => !ids.has(id)) };
  };
  return {
    inbox,
    apply,
    state: () => state,
    sms: () => saved,
    setTransactions: (transactions: State["transactions"]) => void (state = { ...state, transactions }),
    forget: () => void (saved = null),
    post(plan: (state: State) => FinancePlan) {
      const result = plan(state);
      if (!result.ok) throw new Error(result.reason);
      apply(result.saves);
      return result;
    },
    sync: (now: number) =>
      runSmsSync({
        reader: { read: async ({ since, until }) => ({ messages: inbox.filter(({ date }) => date >= since && date <= until), hasMore: false, next: until }) },
        readState: async () => saved,
        writeState: async (next) => void (saved = next),
        owners: () => ({ ...state, debitCards: [] }),
        saveAccount: (item) => apply([{ key: "bankAccounts", item }]),
        saveCard: (item) => apply([{ key: "creditCards", item }]),
        saveRecords: (records) => apply(smsLogUpdates(records, state).map((item) => ({ key: "transactions", item }))),
        transactions: () => state.transactions,
        saveEffects: (effects) => apply(postingUpdates(effects, state.transactions).map((item) => ({ key: "transactions", item }))),
        removeRecords: (fingerprints) => drop(fingerprints),
        isActive: () => true,
        now: () => now,
        config: SMS_SYNC,
      }),
    ask: () => saved && nextQuestion(saved),
    answer(yes: boolean) {
      const question = saved && nextQuestion(saved);
      if (!saved || !question) throw new Error("No question");
      const linked = yes && question.kind === "payment";
      const next = answerQuestion(saved, question.fingerprint, yes, question.postingId);
      if (linked && next !== saved) drop([question.fingerprint]);
      saved = next;
    },
    balance: (id = "a1") => state.bankAccounts.find((item) => item.id === id)?.balance,
    cash: () => state.holdings.find(({ id }) => id === "cash")?.amount,
    smsRows: () => state.transactions.filter(({ source }) => source === "sms").length,
    questions: () => saved?.records.filter(({ question }) => question).length ?? 0,
    outstanding: () => state.creditCards[0]?.outstanding,
  };
}

export const receive = (amount: number, on = DAY, context = at("10:00"), extra = {}) => (state: State) => planReceiveSalary(state, { reminderId: "r1", receivedOn: on, amount, ...extra }, context);
export const repay = (context = at("10:00"), extra = {}) => (state: State) => planSettleDebt(state, { debtId: "d1", amount: 500, on: DAY, accountId: "a1", ...extra }, context);
export const move = (to: string, amount: number, context = at("10:00"), extra = {}) => (state: State) => planTransfer(state, { fromAccountId: "a1", toAccountId: to, amount, on: DAY, ...extra }, context);
