import type { BankAccount, CreditCard } from "@/lib/types";
import type { SmsReader, SmsRecord, SmsState } from "@/lib/sms/types";
import { SMS_SYNC, type SmsSyncConfig } from "@/lib/sms/config";
import { addRecord, fingerprintOf } from "@/lib/sms/dedupe";
import { matchTarget, type SmsOwners } from "@/lib/sms/match";
import { parseSms } from "@/lib/sms/parsers";
import { pruneRecords, reconcile } from "@/lib/sms/reconcile";
import { emptySmsState } from "@/lib/sms/state-store";
import { pairTransfers } from "@/lib/sms/transfers";

export type SmsSyncDeps = {
  reader: Pick<SmsReader, "read">;
  readState: () => Promise<SmsState | null>;
  writeState: (state: SmsState) => Promise<void>;
  owners: () => SmsOwners;
  saveAccount: (account: BankAccount) => void;
  saveCard: (card: CreditCard) => void;
  saveRecords?: (records: SmsRecord[]) => void;
  isActive: () => boolean;
  now?: () => number;
  config?: SmsSyncConfig;
};

export class SmsSyncStopped extends Error {}

export async function runSmsSync(deps: SmsSyncDeps): Promise<SmsState> {
  const { reader, readState, writeState, owners, saveAccount, saveCard, isActive, now = Date.now, config = SMS_SYNC } = deps;
  const until = now();
  const state = (await readState()) ?? emptySmsState(until);
  const { bankAccounts, creditCards } = owners();
  if (bankAccounts.length + creditCards.length === 0) return state;

  let since = state.cursor === undefined ? until - config.firstSyncMs : Math.min(state.cursor, until) - config.overlapMs;
  let records = state.records;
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
      const target = parsed && matchTarget(parsed, owners());
      if (!parsed || !target) continue;
      const { at, direction, amount, balance, outstanding, availableLimit: available, reference, counterparty } = parsed;
      records = addRecord(records, { fingerprint, target, at, direction, amount, balance, outstanding, available, reference, counterparty });
    }
    hasMore = result.hasMore;
    since = result.next;
  }

  if (!isActive()) throw new SmsSyncStopped();
  const next: SmsState = { ...state, records: pairTransfers(records, owners()) };
  const changes = reconcile(owners(), next);
  for (const account of changes.bankAccounts) saveAccount(account);
  for (const card of changes.creditCards) saveCard(card);
  const known = new Set(state.records.map((record) => record.fingerprint));
  const added = next.records.filter((record) => !known.has(record.fingerprint));
  if (added.length) deps.saveRecords?.(added);

  const cursor = hasMore ? since : until;
  const finished = pruneRecords(
    {
      ...next,
      derived: changes.derived,
      seen: Object.fromEntries(Object.entries(seen).filter(([, date]) => date >= cursor - config.seenRetentionMs)),
      cursor,
      lastSyncAt: now(),
      processed,
      updates: changes.bankAccounts.length + changes.creditCards.length,
    },
    until - config.recordRetentionMs
  );
  await writeState(finished);
  return finished;
}
