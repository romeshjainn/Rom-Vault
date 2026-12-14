import { toPaise } from "@/lib/balances";
import { loweredBy, STATEMENT_PAYMENT, statementPaymentId } from "@/lib/card-bills";
import { undoIdOf } from "@/lib/finance/history";
import { localDateIso } from "@/lib/format";
import { CASH_ID } from "@/lib/money";
import type { SmsTarget } from "@/lib/sms/types";
import type { BankAccount, CreditCard, Holding, Transaction, TransactionKind } from "@/lib/types";

export type LedgerPosting = {
  id: string;
  source: "posting" | "edit" | "bill" | "unrecorded-bill";
  target: SmsTarget;
  paise: number;
  effect: number | undefined;
  replaced?: boolean;
  at: number;
  recordedAt: number;
  day: string;
  kind?: TransactionKind;
  other?: { type: "bank"; number?: string } | { type: "cash" } | { type: "holding" };
};

type LedgerMoney = { bankAccounts: BankAccount[]; creditCards: CreditCard[]; holdings?: Holding[] };

const dayOf = (at: number) => localDateIso(new Date(at));

const byTime = (a: Transaction, b: Transaction) => a.at.localeCompare(b.at);

export const recordedAtOf = (entry: Transaction) => Date.parse((entry.idempotencyKey && entry.syncedAt) || entry.at);

const isEdit = (entry: Transaction) => entry.source !== "sms" && !entry.idempotencyKey && entry.to !== undefined;

const isSet = (entry: Transaction) => isEdit(entry) && !entry.undo && (entry.mode ?? "set") === "set";

const targetOf = ({ collection, id }: Transaction["target"]) => `${collection}:${id}`;

export function undoneEdits(transactions: readonly Transaction[]): Set<string> {
  const undone = new Set<string>();
  const byTarget = new Map<string, Transaction[]>();
  for (const entry of transactions.filter(({ source, to }) => source !== "sms" && to !== undefined)) {
    const key = targetOf(entry.target);
    byTarget.set(key, [...(byTarget.get(key) ?? []), entry]);
  }
  for (const entries of byTarget.values()) {
    entries.sort(byTime);
    entries.forEach((undo, index) => {
      if (!undo.undo || !isEdit(undo)) return;
      const passed: string[] = [];
      let amount = undo.from;
      for (const entry of entries.slice(0, index).reverse()) {
        if (amount === undo.to && passed.length) break;
        if (entry.undo || undone.has(entry.id) || entry.to !== amount) continue;
        passed.push(entry.id);
        amount = entry.from;
      }
      if (amount === undo.to) for (const id of passed) undone.add(id);
    });
  }
  return undone;
}

export function isReplacedByEdit(transactions: readonly Transaction[], posting: Transaction, undone = undoneEdits(transactions)) {
  const recordedAt = recordedAtOf(posting);
  return transactions.some((entry) => isSet(entry) && targetOf(entry.target) === targetOf(posting.target) && !undone.has(entry.id) && Date.parse(entry.at) >= recordedAt);
}

function billPostings(transactions: readonly Transaction[], cards: readonly CreditCard[]): LedgerPosting[] {
  const latest = new Map<string, Transaction>();
  for (const entry of [...transactions].sort(byTime)) if (entry.idempotencyKey?.startsWith(STATEMENT_PAYMENT)) latest.set(entry.idempotencyKey, entry);
  return cards.flatMap((card) =>
    (card.statements ?? []).flatMap((statement): LedgerPosting[] => {
      if (!statement.paidOn) return [];
      const id = statementPaymentId(card.id, statement.id);
      const entry = latest.get(id);
      const target = { type: "card", id: card.id } as const;
      if (entry && !entry.undo && entry.delta !== undefined) {
        const at = Date.parse(entry.at);
        return [{ id, source: "bill", target, paise: toPaise(entry.delta), effect: toPaise(entry.delta), at, recordedAt: at, day: statement.paidOn }];
      }
      if (!loweredBy(card, statement.amount, statement.statementDate, statement.paidOn)) return [];
      const at = Date.parse(`${statement.paidOn}T12:00:00`);
      return [{ id, source: "unrecorded-bill", target, paise: -toPaise(statement.amount), effect: -toPaise(statement.amount), at, recordedAt: at, day: statement.paidOn }];
    })
  );
}

export function ledgerPostings(transactions: readonly Transaction[], { bankAccounts, creditCards, holdings = [] }: LedgerMoney): LedgerPosting[] {
  const undone = undoneEdits(transactions);
  const ids = new Set(transactions.map(({ id }) => id));
  const sides = new Map(transactions.flatMap((entry) => (entry.idempotencyKey && !entry.undo ? [[entry.idempotencyKey, entry.target] as const] : [])));

  function otherOf({ idempotencyKey = "" }: Transaction): LedgerPosting["other"] {
    const key = idempotencyKey.endsWith(":out") ? idempotencyKey.replace(/:out$/, ":in") : idempotencyKey.replace(/:in$/, ":out");
    const other = sides.get(key);
    if (!other) return undefined;
    if (other.collection === "bankAccounts") return { type: "bank", number: bankAccounts.find(({ id }) => id === other.id)?.accountNumber };
    const kind = holdings.find(({ id }) => id === other.id)?.kind;
    return { type: kind === "cash" || (!kind && other.id === CASH_ID) ? "cash" : "holding" };
  }

  const postings = transactions.flatMap((entry): LedgerPosting[] => {
    const { id, source, target, idempotencyKey, delta, mode, amount, direction, kind } = entry;
    if (source === "sms" || entry.undo || target.collection === "holdings" || idempotencyKey?.startsWith(STATEMENT_PAYMENT)) return [];
    const type = target.collection === "bankAccounts" ? "bank" : "card";
    const base = { id, target: { type, id: target.id } as const, at: Date.parse(entry.at), recordedAt: recordedAtOf(entry), day: dayOf(Date.parse(entry.at)) };
    if (idempotencyKey) {
      if (ids.has(undoIdOf(id)) || amount === undefined || !direction || type !== "bank") return [];
      const replaced = isReplacedByEdit(transactions, entry, undone);
      const effect = mode === "set" ? 0 : delta === undefined ? undefined : toPaise(delta);
      return [{ ...base, source: "posting", paise: toPaise(amount) * (direction === "credit" ? 1 : -1), effect, replaced, kind, other: kind === "transfer" ? otherOf(entry) : undefined }];
    }
    if (!mode || mode === "set" || !delta || undone.has(id)) return [];
    return [{ ...base, source: "edit", paise: toPaise(delta), effect: kind === "balance" ? 0 : toPaise(delta), replaced: isReplacedByEdit(transactions, entry, undone) }];
  });
  return [...postings, ...billPostings(transactions, creditCards)];
}

export type PostingEffects = Readonly<Record<string, number>>;

export const effectIn = (effects: PostingEffects, { id, effect, replaced }: LedgerPosting) => (replaced ? 0 : (effects[id] ?? effect));

export function postingUpdates(effects: PostingEffects, transactions: readonly Transaction[]): Transaction[] {
  return transactions.flatMap((entry): Transaction[] => {
    const effect = effects[entry.id];
    if (effect === undefined || entry.undo || entry.source === "sms") return [];
    if (!entry.idempotencyKey) {
      if ((entry.kind === "balance") === (effect === 0)) return [];
      const next: Transaction = { ...entry, kind: "balance" };
      if (effect !== 0) delete next.kind;
      return [next];
    }
    if (effect === 0) return entry.mode === "set" ? [] : [{ ...entry, mode: "set" }];
    if (entry.mode !== "set" && entry.delta !== undefined && toPaise(entry.delta) === effect) return [];
    const { mode, ...rest } = entry;
    return [{ ...rest, ...(mode && mode !== "set" ? { mode } : {}), delta: effect / 100 }];
  });
}

export type BalanceFact = { accountId: string; balance: number; at: string };

const SAME_MOMENT_MS = 2_000;

export function balanceQuestion(transactions: readonly Transaction[], account: BankAccount, day: string): BalanceFact | undefined {
  if (account.balance === undefined) return undefined;
  const undone = undoneEdits(transactions);
  const own = transactions.filter(({ target }) => target.collection === "bankAccounts" && target.id === account.id);
  const ids = new Set(own.map(({ id }) => id));
  const takenBack = own.filter(({ id, mode, kind, idempotencyKey }) => (idempotencyKey ? mode === "set" && ids.has(undoIdOf(id)) : kind === "balance" && undone.has(id))).map(({ at }) => dayOf(Date.parse(at)));
  const facts = own.flatMap((entry) => {
    const at = Date.parse(entry.at);
    if (isSet(entry) && !undone.has(entry.id)) return [{ at, balance: entry.to!, explained: false }];
    if (entry.source !== "sms" || entry.to === undefined) return [];
    const moved = entry.direction ? toPaise(entry.amount ?? 0) * (entry.direction === "credit" ? 1 : -1) : 0;
    return [{ at, balance: entry.to, explained: !takenBack.some((taken) => taken <= dayOf(at)) && entry.from !== undefined && toPaise(entry.from) + moved === toPaise(entry.to) }];
  });
  const updated = account.balanceUpdatedOn ? Date.parse(account.balanceUpdatedOn) : undefined;
  const seen = [...facts.map(({ at }) => at), ...own.filter(({ source }) => source === "sms").map(({ at }) => Date.parse(at))];
  if (updated !== undefined && !seen.some((at) => Math.abs(at - updated) <= SAME_MOMENT_MS)) facts.push({ at: updated, balance: account.balance, explained: false });
  const fact = facts
    .filter(({ at, explained }) => dayOf(at) > day || (dayOf(at) === day && !explained))
    .sort((a, b) => b.at - a.at)[0];
  return fact && { accountId: account.id, balance: fact.balance, at: new Date(fact.at).toISOString() };
}
