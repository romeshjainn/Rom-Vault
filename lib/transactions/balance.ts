import { sameAmount, toPaise, withBankBalance, withHoldingAmount, withOutstanding } from "@/lib/balances";
import { statementPaymentId } from "@/lib/card-bills";
import { bankEntry, cardEntry, holdingEntry } from "@/lib/money";
import type { BankAccount, CreditCard, Holding, MoneyCollection, Transaction, TransactionMode } from "@/lib/types";

export type MoneyItem = BankAccount | CreditCard | Holding;

export type MoneyState = { bankAccounts: BankAccount[]; creditCards: CreditCard[]; holdings: Holding[] };

export type BalanceEdit = { source?: "manual" | "edit"; mode?: TransactionMode; delta?: number; undo?: boolean };

export const MONEY_COLLECTIONS = ["bankAccounts", "creditCards", "holdings"] as const satisfies readonly MoneyCollection[];

const AMOUNT_FIELD = { bankAccounts: "balance", creditCards: "outstanding", holdings: "amount" } as const;

const BALANCE_FIELDS: Record<MoneyCollection, readonly string[]> = {
  bankAccounts: ["balance", "balanceUpdatedOn", "balanceHistory"],
  creditCards: ["outstanding", "availableCredit", "minimumDue", "statements", "balanceUpdatedOn", "balanceHistory"],
  holdings: ["amount", "balanceUpdatedOn", "balanceHistory"],
};

export function isMoneyCollection(key: string): key is MoneyCollection {
  return (MONEY_COLLECTIONS as readonly string[]).includes(key);
}

export function amountOf(collection: MoneyCollection, item: MoneyItem): number | undefined {
  return (item as Record<string, unknown>)[AMOUNT_FIELD[collection]] as number | undefined;
}

export function titleOf(collection: MoneyCollection, item: MoneyItem): string {
  if (collection === "bankAccounts") return bankEntry(item as BankAccount).title;
  if (collection === "creditCards") return cardEntry(item as CreditCard).title;
  return holdingEntry(item as Holding).title;
}

export function withAmount<T extends MoneyItem>(collection: MoneyCollection, item: T, amount: number, at: string): T {
  if (collection === "bankAccounts") return withBankBalance(item as BankAccount, amount, at) as T;
  if (collection === "creditCards") return withOutstanding(item as CreditCard, amount, at) as T;
  return withHoldingAmount(item as Holding, amount, at) as T;
}

const isChange = (entry: Pick<Transaction, "mode" | "delta">) => entry.mode !== undefined && entry.mode !== "set" && entry.delta !== undefined;

function keepAsOf<T extends MoneyItem>(collection: MoneyCollection, item: T, base: T): T {
  if (collection === "holdings" || amountOf(collection, base) === undefined || !base.balanceUpdatedOn) return item;
  return item.balanceUpdatedOn === base.balanceUpdatedOn ? item : { ...item, balanceUpdatedOn: base.balanceUpdatedOn };
}

export function replayAmount(entry: Pick<Transaction, "mode" | "to" | "delta">, current: number | undefined): number | undefined {
  if (entry.mode && entry.mode !== "set" && entry.delta !== undefined) return Math.round(((current ?? 0) + entry.delta) * 100) / 100;
  return entry.to;
}

function applyEntries<T extends MoneyItem>(collection: MoneyCollection, item: T, entries: readonly Transaction[]): T {
  let next = item;
  for (const entry of entries) {
    if (entry.target.collection !== collection || entry.target.id !== item.id) continue;
    const amount = replayAmount(entry, amountOf(collection, next));
    if (amount === undefined) continue;
    const changed = withAmount(collection, next, amount, entry.at);
    next = isChange(entry) ? keepAsOf(collection, changed, next) : changed;
  }
  return next;
}

export function withPendingItem<T extends MoneyItem>(collection: MoneyCollection, item: T, entries: readonly Transaction[]): T {
  return entries.length ? applyEntries(collection, item, entries) : item;
}

export function withPending<S extends MoneyState>(state: S, entries: readonly Transaction[]): S {
  if (!entries.length) return state;
  const next = { ...state };
  for (const collection of MONEY_COLLECTIONS) {
    if (!entries.some((entry) => entry.target.collection === collection)) continue;
    (next[collection] as MoneyItem[]) = (state[collection] as MoneyItem[]).map((item) => applyEntries(collection, item, entries));
  }
  return next;
}

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

export function keepBaseBalance<T extends MoneyItem>(collection: MoneyCollection, item: T, shown: T, base: T): T {
  const next = { ...item } as Record<string, unknown>;
  const from = base as Record<string, unknown>;
  for (const field of BALANCE_FIELDS[collection]) {
    const owned = field === AMOUNT_FIELD[collection] || field === "balanceUpdatedOn" || field === "balanceHistory";
    if (!owned && !same(next[field], (shown as Record<string, unknown>)[field])) continue;
    if (from[field] === undefined) delete next[field];
    else next[field] = from[field];
  }
  return next as T;
}

type PlanInput<T extends MoneyItem> = {
  collection: MoneyCollection;
  item: T;
  base: T | undefined;
  shown: T | undefined;
  native: boolean;
  edit?: BalanceEdit;
  id: string;
  at: string;
};

type BillChange = { idempotencyKey: string; undo: boolean };

function billChange(collection: MoneyCollection, item: MoneyItem, shown: MoneyItem | undefined): BillChange | undefined {
  if (collection !== "creditCards" || !shown) return undefined;
  const [after, before] = [item as CreditCard, shown as CreditCard];
  const paise = toPaise(before.outstanding) - toPaise(after.outstanding);
  for (const statement of after.statements ?? []) {
    const previous = before.statements?.find(({ id }) => id === statement.id);
    const undo = !statement.paidOn;
    if (!previous || Boolean(previous.paidOn) === !undo || toPaise(statement.amount) !== (undo ? -paise : paise)) continue;
    return { idempotencyKey: statementPaymentId(after.id, statement.id), undo };
  }
  return undefined;
}

export function planMoneySave<T extends MoneyItem>({ collection, item: edited, base, shown, native, edit, id, at }: PlanInput<T>) {
  const bill = edit ? undefined : billChange(collection, edited, shown);
  const spent = edit?.mode !== undefined && edit.mode !== "set" && edit.delta !== undefined;
  const item = base && (spent || (bill && !bill.undo)) ? keepAsOf(collection, edited, base) : edited;
  const from = shown ? amountOf(collection, shown) : undefined;
  const to = amountOf(collection, item);
  const changed = base !== undefined && to !== undefined && !sameAmount(from, to);
  const mode = bill ? "paid" : (edit?.mode ?? "set");
  const delta = bill ? (toPaise(to ?? 0) - toPaise(from ?? 0)) / 100 : edit?.delta;
  const entry: Transaction | null = changed
    ? {
        id,
        source: bill ? "manual" : (edit?.source ?? "edit"),
        target: { collection, id: item.id },
        title: titleOf(collection, item),
        at,
        device: native ? "android" : "web",
        ...(from !== undefined ? { from } : {}),
        to,
        mode,
        ...(mode !== "set" && delta !== undefined ? { delta } : {}),
        ...(edit?.undo || bill?.undo ? { undo: true } : {}),
        ...(bill ? { idempotencyKey: bill.idempotencyKey } : {}),
      }
    : null;
  if (!native || !base) return { save: item as T | null, entry };
  const kept = keepBaseBalance(collection, item, shown ?? base, base);
  return { save: same(kept, base) ? null : kept, entry };
}

export function replayPending<T extends MoneyItem>(collection: MoneyCollection, base: T, entry: Transaction, syncedAt: string) {
  const from = amountOf(collection, base);
  const to = replayAmount(entry, from);
  const moved = isChange(entry);
  const at = moved && collection === "holdings" && base.balanceUpdatedOn && base.balanceUpdatedOn > entry.at ? base.balanceUpdatedOn : entry.at;
  const changed = to === undefined ? base : withAmount(collection, base, to, at);
  const item = moved ? keepAsOf(collection, changed, base) : changed;
  const log: Transaction = { ...entry, title: titleOf(collection, item), to, syncedAt };
  if (from === undefined) delete log.from;
  else log.from = from;
  return { item, log };
}
