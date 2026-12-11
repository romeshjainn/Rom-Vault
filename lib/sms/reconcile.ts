import type { BankAccount, CreditCard } from "@/lib/types";
import type { SmsAnchor, SmsDerived, SmsRecord, SmsState, SmsTarget } from "@/lib/sms/types";
import { sameAmount, toPaise, withAvailableCredit, withBankBalance, withOutstanding } from "@/lib/balances";
import { targetKey } from "@/lib/sms/match";

export type Reconciled = { bankAccounts: BankAccount[]; creditCards: CreditCard[]; derived: Record<string, SmsDerived> };

const signed = (type: SmsTarget["type"], { direction, amount = 0 }: SmsRecord) =>
  toPaise(amount) * ((direction === "credit") === (type === "bank") ? 1 : -1);

const ofTarget = (records: SmsRecord[], key: string) => records.filter(({ target }) => targetKey(target) === key);

function latest(records: SmsRecord[], field: "balance" | "outstanding" | "available"): SmsAnchor | undefined {
  let found: SmsAnchor | undefined;
  for (const { [field]: amount, at } of records) if (amount !== undefined && (!found || at >= found.at)) found = { amount, at };
  return found;
}

function storedAnchor(amount: number | undefined, updatedOn: string | undefined, derived: SmsDerived | undefined): SmsAnchor | undefined {
  if (amount === undefined || !updatedOn) return undefined;
  const at = Date.parse(updatedOn);
  if (Number.isNaN(at)) return undefined;
  return derived && derived.at === at && sameAmount(derived.amount, amount) ? derived.anchor : { amount, at };
}

function derive(type: SmsTarget["type"], records: SmsRecord[], stated: SmsAnchor | undefined, stored: SmsAnchor | undefined): SmsDerived | null {
  const anchor = stated && stored ? (stored.at > stated.at ? stored : stated) : (stated ?? stored);
  if (!anchor) return null;
  const later = records.filter((record) => record.direction && record.at > anchor.at);
  const paise = later.reduce((sum, record) => sum + signed(type, record), toPaise(anchor.amount));
  if (paise < 0 && (type === "bank" || anchor.amount >= 0)) return null;
  return { amount: paise / 100, at: later.reduce((at, record) => Math.max(at, record.at), anchor.at), anchor };
}

function reconcileAccount(account: BankAccount, state: SmsState): { item: BankAccount; derived: SmsDerived } | null {
  const key = targetKey({ type: "bank", id: account.id });
  const records = ofTarget(state.records, key);
  const derived = derive("bank", records, latest(records, "balance"), storedAnchor(account.balance, account.balanceUpdatedOn, state.derived[key]));
  if (records.length === 0 || !derived || sameAmount(derived.amount, account.balance)) return null;
  return { item: withBankBalance(account, derived.amount, new Date(derived.at).toISOString()), derived };
}

function availableOn(records: SmsRecord[], editedAt: number | undefined) {
  const available = latest(records, "available");
  if (!available || (editedAt !== undefined && editedAt > available.at)) return undefined;
  const stale = records.some((record) => record.direction && record.available === undefined && record.at > available.at);
  return stale ? undefined : available.amount;
}

function reconcileCard(card: CreditCard, state: SmsState): { item: CreditCard; derived?: SmsDerived } | null {
  const key = targetKey({ type: "card", id: card.id });
  const records = ofTarget(state.records, key);
  if (records.length === 0) return null;
  const saved = storedAnchor(card.outstanding, card.balanceUpdatedOn, state.derived[key]);
  const untouched = card.outstanding === 0 && !card.balanceUpdatedOn;
  const derived = derive("card", records, latest(records, "outstanding"), untouched ? { amount: 0, at: state.startedAt } : saved);
  const changed = derived !== null && !sameAmount(derived.amount, card.outstanding);
  const updated = changed ? withOutstanding(card, derived.amount, new Date(derived.at).toISOString()) : card;
  const item = withAvailableCredit(updated, availableOn(records, saved?.at));
  return item === card ? null : { item, ...(changed && { derived }) };
}

export function reconcile(money: { bankAccounts: BankAccount[]; creditCards: CreditCard[] }, state: SmsState): Reconciled {
  const result: Reconciled = { bankAccounts: [], creditCards: [], derived: { ...state.derived } };
  for (const account of money.bankAccounts) {
    const next = reconcileAccount(account, state);
    if (!next) continue;
    result.bankAccounts.push(next.item);
    result.derived[targetKey({ type: "bank", id: account.id })] = next.derived;
  }
  for (const card of money.creditCards) {
    const next = reconcileCard(card, state);
    if (!next) continue;
    result.creditCards.push(next.item);
    if (next.derived) result.derived[targetKey({ type: "card", id: card.id })] = next.derived;
  }
  return result;
}

export function pruneRecords(state: SmsState, before: number): SmsState {
  const old = state.records.filter(({ at }) => at < before);
  if (old.length === 0) return state;
  const derived = Object.fromEntries(
    Object.entries(state.derived).map(([key, value]): [string, SmsDerived] => {
      if (value.anchor.at >= before) return [key, value];
      const type = key.startsWith("bank:") ? "bank" : "card";
      const folded = ofTarget(old, key).filter((record) => record.direction && record.at > value.anchor.at);
      const paise = folded.reduce((sum, record) => sum + signed(type, record), toPaise(value.anchor.amount));
      return [key, { ...value, anchor: { amount: paise / 100, at: before - 1 } }];
    })
  );
  return { ...state, derived, records: state.records.filter(({ at }) => at >= before) };
}
