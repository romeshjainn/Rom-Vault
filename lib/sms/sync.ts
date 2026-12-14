import type { BankAccount, CreditCard, Holding, Transaction } from "@/lib/types";
import { ledgerPostings, undoneEdits, type PostingEffects } from "@/lib/finance/ledger";
import { undoIdOf } from "@/lib/finance/history";
import { isStatementPaymentUndone } from "@/lib/card-bills";
import type { SmsReader, SmsRecord, SmsState, UnmatchedSms } from "@/lib/sms/types";
import { SMS_SYNC, type SmsSyncConfig } from "@/lib/sms/config";
import { addRecord, fingerprintOf } from "@/lib/sms/dedupe";
import { matchTarget, ownersKeyOf, targetKey, type SmsOwners } from "@/lib/sms/match";
import { parseSms } from "@/lib/sms/parsers";
import { pruneRecords, reconcile } from "@/lib/sms/reconcile";
import { closeQuestions, matchPostings } from "@/lib/sms/questions";
import { emptySmsState } from "@/lib/sms/state-store";
import { pairTransfers } from "@/lib/sms/transfers";

export type SmsSyncDeps = {
  reader: Pick<SmsReader, "read">;
  readState: () => Promise<SmsState | null>;
  writeState: (state: SmsState) => Promise<void>;
  owners: () => SmsOwners & { holdings?: Holding[] };
  saveAccount: (account: BankAccount) => void;
  saveCard: (card: CreditCard) => void;
  saveRecords?: (records: SmsRecord[]) => void;
  settlePending?: () => Promise<boolean>;
  transactions?: () => readonly Transaction[];
  saveEffects?: (effects: PostingEffects) => void;
  onMerchant?: (fingerprint: string, merchant: string) => void;
  removeRecords?: (fingerprints: string[]) => void;
  isActive: () => boolean;
  now?: () => number;
  config?: SmsSyncConfig;
};

export class SmsSyncStopped extends Error {}

export class SmsSyncDeferred extends Error {}

export { answerQuestion } from "@/lib/sms/questions";

const POSTING_MARGIN_MS = 7 * 86_400_000;

const LOGGED = ["at", "direction", "amount", "balance", "outstanding", "reference", "counterparty"] as const;

function toRecord({ issuer, kind, tail, ...fields }: UnmatchedSms, owners: SmsOwners): SmsRecord | null {
  const target = matchTarget({ issuer, kind, tail }, owners);
  return target && { ...fields, target };
}

export async function runSmsSync(deps: SmsSyncDeps): Promise<SmsState> {
  const { reader, readState, writeState, owners, saveAccount, saveCard, isActive, now = Date.now, config = SMS_SYNC } = deps;
  const settle = async () => {
    if (deps.settlePending && !(await deps.settlePending())) throw new SmsSyncDeferred();
  };
  const until = now();
  const state = (await readState()) ?? emptySmsState(until);
  const { bankAccounts, creditCards } = owners();
  if (bankAccounts.length + creditCards.length === 0) return state;

  let since = state.cursor === undefined ? until - config.firstSyncMs : Math.min(state.cursor, until) - config.overlapMs;
  await settle();
  let records = state.records;
  let unmatched = state.unmatched ?? [];
  let processed = 0;
  let hasMore = true;
  const seen = { ...state.seen };

  for (let page = 0; hasMore && page < config.maxPages; page++) {
    const result = await reader.read({ since, until, limit: config.pageSize });
    for (const message of result.messages) {
      const fingerprint = await fingerprintOf(message);
      if (seen[fingerprint] !== undefined) continue;
      seen[fingerprint] = message.date;
      processed++;
      const parsed = parseSms(message);
      if (!parsed) continue;
      const { issuer, kind, tail, at, direction, amount, balance, outstanding, availableLimit: available, reference, counterparty, merchant, hint } = parsed;
      const found: UnmatchedSms = { fingerprint, issuer, kind, tail, at, direction, amount, balance, outstanding, available, reference, counterparty, ...(hint ? { hint } : {}) };
      if (merchant) deps.onMerchant?.(fingerprint, merchant);
      const record = toRecord(found, owners());
      if (record) records = addRecord(records, record);
      else unmatched = [...unmatched, found];
    }
    hasMore = result.hasMore;
    since = result.next;
  }

  const ownersKey = await ownersKeyOf(owners());
  if (!isActive()) throw new SmsSyncStopped();
  await settle();
  if (!isActive()) throw new SmsSyncStopped();

  if (ownersKey !== state.ownersKey) {
    const waiting: UnmatchedSms[] = [];
    for (const message of unmatched) {
      const record = toRecord(message, owners());
      if (record) records = addRecord(records, record);
      else waiting.push(message);
    }
    unmatched = waiting;
  }

  const known = new Map(state.records.map((record) => [record.fingerprint, record]));
  const transactions = deps.transactions?.() ?? [];
  const rows = new Map(transactions.flatMap((entry) => (entry.source === "sms" ? [[entry.id, entry] as const] : [])));
  const anyRow = (fingerprint: string) => rows.get(`sms-${fingerprint}`);
  const rowOf = (fingerprint: string) => (anyRow(fingerprint)?.direction ? anyRow(fingerprint) : undefined);
  const isStated = (record: SmsRecord) => record.balance !== undefined || record.outstanding !== undefined;
  const keepFrom = until - config.recordRetentionMs;
  const postings = ledgerPostings(transactions, owners()).filter(({ at, recordedAt }) => Math.max(at, recordedAt) >= keepFrom - POSTING_MARGIN_MS);
  const ids = new Set(transactions.map(({ id }) => id));
  const undone = undoneEdits(transactions);
  const isUndone = (id: string) => ids.has(undoIdOf(id)) || undone.has(id) || isStatementPaymentUndone(owners().creditCards, id);
  const dated = records.map((record) => {
    if (known.has(record.fingerprint) || record.appliedAt !== undefined) return record;
    const row = anyRow(record.fingerprint);
    return { ...record, appliedAt: row ? (row.syncedAt ? Date.parse(row.syncedAt) : undefined) : until };
  });
  const isRowTime = (at: number) => transactions.some((entry) => entry.source === "sms" && Date.parse(entry.at) === at);
  const updatedOn = new Map(
    [...owners().bankAccounts.map((item) => ["bank", item] as const), ...owners().creditCards.map((item) => ["card", item] as const)].flatMap(([type, { id, balanceUpdatedOn }]) =>
      balanceUpdatedOn ? [[targetKey({ type, id }), Date.parse(balanceUpdatedOn)] as const] : []
    )
  );
  const wasLinked = ({ target, fingerprint, at }: SmsRecord) => {
    const updatedAt = updatedOn.get(targetKey(target)) ?? 0;
    return !state.derived[targetKey(target)] && !known.has(fingerprint) && !rowOf(fingerprint) && at <= updatedAt && isRowTime(updatedAt);
  };
  const isResolved = ({ fingerprint, direction }: SmsRecord) => direction !== undefined && !known.has(fingerprint) && anyRow(fingerprint) !== undefined && !rowOf(fingerprint);
  const matched = matchPostings(pairTransfers(dated, owners()), { postings, effects: state.effects ?? {}, isUndone, rowOf, wasLinked, isResolved });
  const changes = reconcile(owners(), { ...state, records: matched }, { postings, known, isRowTime, hasRow: (fingerprint) => rowOf(fingerprint) !== undefined });
  const anchors = new Map(Object.entries(changes.derived).map(([key, { anchor }]) => [key, anchor.at]));
  const next: SmsState = { ...state, records: closeQuestions(changes.records, { postings, effects: changes.effects }, anchors) };
  for (const account of changes.bankAccounts) saveAccount(account);
  for (const card of changes.creditCards) saveCard(card);
  deps.saveEffects?.(changes.effects);
  const replaced = next.records.filter((record) => record.postedId && !isStated(record) && rowOf(record.fingerprint)).map(({ fingerprint }) => fingerprint);
  if (replaced.length) deps.removeRecords?.(replaced);
  const changed = next.records.filter((record) => {
    const before = known.get(record.fingerprint);
    if (isResolved(record)) return false;
    if (record.postedId) return isStated(record) && (!anyRow(record.fingerprint) || rowOf(record.fingerprint) !== undefined);
    return (
      !before || before.postedId || (record.notSame && !rowOf(record.fingerprint)) || LOGGED.some((field) => before[field] !== record[field])
    );
  });
  if (changed.length) deps.saveRecords?.(changed);

  const cursor = hasMore ? since : until;
  const finished = pruneRecords(
    {
      ...next,
      derived: changes.derived,
      effects: Object.fromEntries(Object.entries(changes.effects).filter(([id]) => postings.some((posting) => posting.id === id))),
      unmatched: unmatched.filter(({ at }) => at >= until - config.recordRetentionMs),
      ownersKey,
      seen: Object.fromEntries(Object.entries(seen).filter(([, date]) => date >= cursor - config.seenRetentionMs)),
      cursor,
      lastSyncAt: now(),
      processed,
      updates: changes.bankAccounts.length + changes.creditCards.length,
    },
    keepFrom,
    postings
  );
  await writeState(finished);
  return finished;
}
