import type { SmsMessage, SmsRecord } from "@/lib/sms/types";
import { normalizeSms } from "@/lib/sms/classify";
import { issuerOfSender } from "@/lib/sms/senders";

const REFERENCE_WINDOW_MS = 3 * 86_400_000;
const REPEAT_WINDOW_MS = 3 * 60_000;
const STATED = ["balance", "outstanding", "available"] as const;

export async function fingerprintOf({ address, body, date }: SmsMessage) {
  const source = `${issuerOfSender(address)?.id ?? address}|${date}|${normalizeSms(body)}`;
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source)));
  return Array.from(digest.slice(0, 16), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const sameTarget = (a: SmsRecord, b: SmsRecord) => a.target.type === b.target.type && a.target.id === b.target.id;

const statedDiffers = (a: SmsRecord, b: SmsRecord) => STATED.some((key) => a[key] !== undefined && b[key] !== undefined && a[key] !== b[key]);

const repeatsStated = (a: SmsRecord, b: SmsRecord) => !statedDiffers(a, b) && STATED.some((key) => a[key] !== undefined && a[key] === b[key]);

function isDuplicate(a: SmsRecord, b: SmsRecord) {
  if (a.fingerprint === b.fingerprint) return true;
  if (!sameTarget(a, b)) return false;
  const gap = Math.abs(a.at - b.at);
  if (!a.direction || !b.direction) return gap <= REPEAT_WINDOW_MS && repeatsStated(a, b);
  if (a.direction !== b.direction || a.amount !== b.amount) return false;
  if (a.reference && b.reference) return a.reference === b.reference && gap <= REFERENCE_WINDOW_MS;
  return !statedDiffers(a, b) && gap <= REPEAT_WINDOW_MS;
}

const MERGED = ["direction", "amount", ...STATED, "reference", "counterparty", "hint"] as const;

function merge(existing: SmsRecord, next: SmsRecord): SmsRecord {
  if (!MERGED.some((key) => existing[key] === undefined && next[key] !== undefined)) return existing;
  const addsStated = STATED.some((key) => existing[key] === undefined && next[key] !== undefined);
  return {
    ...existing,
    at: addsStated ? Math.max(existing.at, next.at) : existing.at,
    direction: existing.direction ?? next.direction,
    amount: existing.amount ?? next.amount,
    balance: existing.balance ?? next.balance,
    outstanding: existing.outstanding ?? next.outstanding,
    available: existing.available ?? next.available,
    reference: existing.reference ?? next.reference,
    counterparty: existing.counterparty ?? next.counterparty,
    hint: existing.hint ?? next.hint,
  };
}

export function addRecord(records: SmsRecord[], next: SmsRecord): SmsRecord[] {
  const index = records.findIndex((record) => isDuplicate(record, next));
  if (index < 0) return [...records, next];
  const merged = merge(records[index], next);
  return merged === records[index] ? records : records.map((record, at) => (at === index ? merged : record));
}
