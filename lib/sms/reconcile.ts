import type { BankAccount, CreditCard } from "@/lib/types";
import type { SmsAnchor, SmsDerived, SmsRecord, SmsState, SmsTarget } from "@/lib/sms/types";
import { toPaise, withAvailableCredit, withBankBalance, withOutstanding } from "@/lib/balances";
import { effectIn, type LedgerPosting, type PostingEffects } from "@/lib/finance/ledger";
import { localDateIso } from "@/lib/format";
import { targetKey } from "@/lib/sms/match";

export type Reconciled = {
  bankAccounts: BankAccount[];
  creditCards: CreditCard[];
  derived: Record<string, SmsDerived>;
  records: SmsRecord[];
  effects: Record<string, number>;
};

export type ReconcileContext = {
  postings?: readonly LedgerPosting[];
  known?: ReadonlyMap<string, SmsRecord>;
  hasRow?: (fingerprint: string) => boolean;
  isRowTime?: (at: number) => boolean;
};

const MAX_UNSURE = 8;

export const signedPaise = (type: SmsTarget["type"], { direction, amount = 0 }: Pick<SmsRecord, "direction" | "amount">) =>
  direction ? toPaise(amount) * ((direction === "credit") === (type === "bank") ? 1 : -1) : 0;

const ofTarget = (records: SmsRecord[], key: string) => records.filter(({ target }) => targetKey(target) === key);

function latest(records: SmsRecord[], field: "available"): SmsAnchor | undefined {
  let found: SmsAnchor | undefined;
  for (const { [field]: amount, at } of records) if (amount !== undefined && (!found || at >= found.at)) found = { amount, at };
  return found;
}

function counted(type: SmsTarget["type"], record: SmsRecord, since: number, postings: ReadonlyMap<string, LedgerPosting>, effects: PostingEffects) {
  const moved = record.at > since ? signedPaise(type, record) : 0;
  if (!record.postedId) return moved;
  const posting = postings.get(record.postedId);
  return posting ? moved - (effectIn(effects, posting) ?? 0) : 0;
}

function matchingSubset(postings: readonly LedgerPosting[], paise: number): LedgerPosting[] {
  if (postings.length > MAX_UNSURE) return [];
  for (let mask = 1; mask < 1 << postings.length; mask++) {
    const picked = postings.filter((_, index) => mask & (1 << index));
    if (picked.reduce((sum, posting) => sum + posting.paise, 0) === paise) return picked;
  }
  return [];
}

type Anchor = { paise: number; at: number };

type Item = { target: SmsTarget; amount: number | undefined; updatedOn: string | undefined; field: "balance" | "outstanding"; untouchedSince?: number };

type Settled = { amount: number; at: number; changed: boolean; anchored: boolean; derived: SmsDerived | undefined; records: Map<string, SmsRecord> };

function settle({ target, amount, updatedOn, field, untouchedSince }: Item, state: SmsState, { postings = [], known = new Map(), hasRow = () => false, isRowTime = () => false }: ReconcileContext, effects: Record<string, number>): Settled | null {
  const key = targetKey(target);
  const { type } = target;
  const records = ofTarget(state.records, key);
  if (records.length === 0) return null;
  const derived = state.derived[key];
  const own = postings.filter((posting) => targetKey(posting.target) === key);
  const byId = new Map(own.map((posting) => [posting.id, posting]));
  const linked = new Map(records.flatMap(({ postedId, question, at }) => (postedId && !question ? [[postedId, at] as const] : [])));
  const assumed = new Set(records.flatMap(({ postedId, question }) => (postedId && question ? [postedId] : [])));
  const value = (record: SmsRecord, since: number) => counted(type, record, since, byId, effects);
  const updatedAt = updatedOn ? Date.parse(updatedOn) : Number.NaN;
  const held = derived !== undefined && derived.at === updatedAt;
  const updates = new Map<string, SmsRecord>();
  let anchor: Anchor | undefined;

  if (untouchedSince !== undefined) anchor = { paise: 0, at: untouchedSince };
  else if (amount !== undefined && held) anchor = { paise: toPaise(derived.anchor.amount) + toPaise(amount) - toPaise(derived.amount), at: derived.anchor.at };
  else if (amount !== undefined && !Number.isNaN(updatedAt)) {
    anchor = { paise: toPaise(amount), at: updatedAt };
    const fromMessage = isRowTime(updatedAt);
    if (fromMessage) {
      const alreadyCounted = records.filter((record) => {
        const before = known.get(record.fingerprint);
        return record.at <= updatedAt && !hasRow(record.fingerprint) && (!before || before.postedId === record.postedId);
      });
      for (const record of alreadyCounted) anchor.paise -= value(record, updatedAt);
    } else {
      for (const posting of own) if (posting.recordedAt <= updatedAt && !posting.replaced) effects[posting.id] = 0;
    }
  }

  for (const record of records) {
    if (!record.included) continue;
    for (const [id, included] of Object.entries(record.included)) {
      const posting = byId.get(id);
      if (!posting || !anchor || anchor.at !== record.at || linked.has(id)) continue;
      const effect = effectIn(effects, posting) ?? 0;
      if (included === (effect === 0)) continue;
      anchor.paise += included ? -effect : posting.paise;
      effects[id] = included ? 0 : posting.paise;
    }
    const answered = { ...record };
    delete answered.included;
    updates.set(record.fingerprint, answered);
  }

  const statedBefore = (record: SmsRecord) => known.get(record.fingerprint)?.[field] !== undefined;
  const statements = records.filter((record) => record[field] !== undefined).sort((a, b) => a.at - b.at);
  const seen = statements.filter((record) => statedBefore(record) && anchor && record.at > anchor.at).at(-1);
  if (seen && anchor && amount !== undefined && (held || !derived)) {
    const later = records.filter((record) => known.has(record.fingerprint) && record.at > seen.at);
    anchor = { paise: toPaise(amount) - later.reduce((sum, record) => sum + value(record, seen.at), 0), at: seen.at };
  }

  const anchorRecord = records.find((record) => record.at === anchor?.at && (updates.get(record.fingerprint) ?? record).unsure);
  let doubtful = new Set((anchorRecord && (updates.get(anchorRecord.fingerprint) ?? anchorRecord).unsure) ?? []);
  let anchored = false;
  for (const statement of statements) {
    if (anchor && statement.at <= anchor.at) continue;
    const stated = toPaise(statement[field]!);
    const day = localDateIso(new Date(statement.at));
    const free = own.filter((posting) => posting.source !== "unrecorded-bill" && !linked.has(posting.id) && effectIn(effects, posting) !== 0);
    const inside = free.filter((posting) => posting.recordedAt <= statement.at || posting.day < day);
    const unsure = free.filter((posting) => posting.recordedAt > statement.at && posting.day === day);
    const sum = (list: readonly LedgerPosting[]) => list.reduce((total, { paise }) => total + paise, 0);
    let expected: number | undefined;
    if (anchor) {
      const since = anchor.at;
      expected =
        anchor.paise -
        own.reduce((total, posting) => total + (posting.source !== "unrecorded-bill" || linked.has(posting.id) ? (effectIn(effects, posting) ?? 0) : 0), 0) +
        records.reduce((total, record) => total + (record.at > since && record.at <= statement.at ? signedPaise(type, record) : 0), 0) +
        sum(inside);
    }
    const since = anchor;
    const offsetting = since !== undefined && inside.some((posting) => posting.recordedAt > since.at && posting.day <= localDateIso(new Date(since.at)));
    const explained = expected === stated && !offsetting;
    const included = expected === stated || expected === undefined ? [] : matchingSubset(
            unsure.filter(({ id }) => !assumed.has(id)),
            stated - expected
          );
    const onTop = [
      ...free.filter((posting) => !inside.includes(posting) && !included.includes(posting)),
      ...own.filter((posting) => !posting.replaced && (linked.get(posting.id) ?? 0) > statement.at),
    ];
    for (const posting of own) {
      if (onTop.includes(posting)) effects[posting.id] = posting.paise;
      else if (!posting.replaced && (posting.recordedAt <= statement.at || posting.day <= day || linked.has(posting.id))) effects[posting.id] = 0;
    }
    const next: SmsRecord = { ...(updates.get(statement.fingerprint) ?? statement) };
    if (explained) next.before = (stated - signedPaise(type, statement)) / 100;
    const asks = own.filter((posting) => posting.recordedAt > statement.at && posting.day === day && !linked.has(posting.id) && !posting.replaced && (doubtful.has(posting.id) || (!explained && unsure.includes(posting))));
    doubtful = new Set(asks.map(({ id }) => id));
    if (asks.length) next.unsure = [...doubtful];
    else delete next.unsure;
    updates.set(statement.fingerprint, next);
    anchor = { paise: stated + sum(onTop), at: statement.at };
    anchored = true;
  }
  if (!anchor) return { amount: amount ?? 0, at: updatedAt, changed: false, anchored, derived, records: updates };

  const since = anchor.at;
  for (const { postedId, question, at } of records) {
    const posting = postedId && !question ? byId.get(postedId) : undefined;
    if (!posting || posting.replaced || at > since) continue;
    anchor.paise -= effectIn(effects, posting) ?? 0;
    effects[posting.id] = 0;
  }
  const total = anchor.paise + records.reduce((sum, record) => sum + value(record, since), 0);
  const rejected = total < 0 && (type === "bank" || anchor.paise >= 0);
  const newest = records.reduce((at, record) => (record.direction && !record.postedId ? Math.max(at, record.at) : at), since);
  const changed = !rejected && (amount === undefined || total !== toPaise(amount));
  const at = changed || (anchored && !rejected) ? newest : updatedAt;
  const now = changed ? total / 100 : (amount ?? 0);
  return { amount: now, at, changed, anchored: anchored && !rejected, derived: { amount: now, at, anchor: { amount: anchor.paise / 100, at: since } }, records: updates };
}

function reconcileAccount(account: BankAccount, settled: Settled): BankAccount {
  if (!settled.changed && !settled.anchored) return account;
  const at = new Date(settled.at).toISOString();
  if (settled.changed) return { ...withBankBalance(account, settled.amount, at), balanceUpdatedOn: at };
  return account.balanceUpdatedOn === at ? account : { ...account, balanceUpdatedOn: at };
}

function availableOn(records: SmsRecord[], editedAt: number | undefined) {
  const available = latest(records, "available");
  if (!available || (editedAt !== undefined && editedAt > available.at)) return undefined;
  const stale = records.some((record) => record.direction && record.available === undefined && record.at > available.at);
  return stale ? undefined : available.amount;
}

function reconcileCard(card: CreditCard, settled: Settled, state: SmsState): CreditCard {
  const key = targetKey({ type: "card", id: card.id });
  const edited = card.balanceUpdatedOn ? Date.parse(card.balanceUpdatedOn) : undefined;
  const derived = state.derived[key];
  const editedAt = edited !== undefined && derived?.at === edited ? derived.anchor.at : edited;
  let item = card;
  if (settled.changed || settled.anchored) {
    const at = new Date(settled.at).toISOString();
    const updated = settled.changed ? withOutstanding(card, settled.amount, at) : card;
    item = updated.balanceUpdatedOn === at ? updated : { ...updated, balanceUpdatedOn: at };
  }
  return withAvailableCredit(item, availableOn(ofTarget(state.records, key), editedAt));
}

export function reconcile(money: { bankAccounts: BankAccount[]; creditCards: CreditCard[] }, state: SmsState, context: ReconcileContext = {}): Reconciled {
  const result: Reconciled = { bankAccounts: [], creditCards: [], derived: { ...state.derived }, records: state.records, effects: { ...state.effects } };
  const updates = new Map<string, SmsRecord>();
  const keep = (target: SmsTarget, settled: Settled) => {
    for (const [fingerprint, record] of settled.records) updates.set(fingerprint, record);
    if (settled.derived && !Number.isNaN(settled.at)) result.derived[targetKey(target)] = settled.derived;
  };
  for (const account of money.bankAccounts) {
    const target = { type: "bank", id: account.id } as const;
    const settled = settle({ target, amount: account.balance, updatedOn: account.balanceUpdatedOn, field: "balance" }, state, context, result.effects);
    if (!settled) continue;
    const item = reconcileAccount(account, settled);
    if (item !== account) result.bankAccounts.push(item);
    keep(target, settled);
  }
  for (const card of money.creditCards) {
    const target = { type: "card", id: card.id } as const;
    const untouchedSince = card.outstanding === 0 && !card.balanceUpdatedOn ? state.startedAt : undefined;
    const settled = settle({ target, amount: card.outstanding, updatedOn: card.balanceUpdatedOn, field: "outstanding", untouchedSince }, state, context, result.effects);
    if (!settled) continue;
    const item = reconcileCard(card, settled, state);
    if (item !== card) result.creditCards.push(item);
    keep(target, settled);
  }
  result.records = state.records.map((record) => updates.get(record.fingerprint) ?? record);
  return result;
}

export function pruneRecords(state: SmsState, before: number, postings: readonly LedgerPosting[] = []): SmsState {
  const old = state.records.filter(({ at }) => at < before);
  if (old.length === 0) return state;
  const byId = new Map(postings.map((posting) => [posting.id, posting]));
  const derived = Object.fromEntries(
    Object.entries(state.derived).map(([key, value]): [string, SmsDerived] => {
      const type = key.startsWith("bank:") ? "bank" : "card";
      const paise = ofTarget(old, key).reduce((sum, record) => sum + counted(type, record, value.anchor.at, byId, state.effects ?? {}), toPaise(value.anchor.amount));
      return [key, { ...value, anchor: { amount: paise / 100, at: Math.max(value.anchor.at, before - 1) } }];
    })
  );
  return { ...state, derived, records: state.records.filter(({ at }) => at >= before) };
}
