import { daysUntil } from "@/lib/format";
import { toPaise } from "@/lib/balances";
import type { Transaction, TransactionKind } from "@/lib/types";

const MAX_ID_LENGTH = 64;

function hash(text: string, seed: number) {
  let a = 0xdeadbeef ^ seed;
  let b = 0x41c6ce57 ^ seed;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).padStart(11, "0");
}

export function transactionIdFor(key: string) {
  return key.length <= MAX_ID_LENGTH ? key : `${key.slice(0, key.indexOf(":") + 1)}${hash(key, 1)}${hash(key, 2)}`;
}

export const undoIdOf = (id: string) => transactionIdFor(`${id}:undo`);

export function activeTransactions(transactions: readonly Transaction[]): Transaction[] {
  const ids = new Set(transactions.map(({ id }) => id));
  return transactions.filter((entry) => !entry.undo && !ids.has(undoIdOf(entry.id)));
}

export function newestFirst(a: Transaction, b: Transaction) {
  return b.at.localeCompare(a.at) || b.id.localeCompare(a.id);
}

const SMS_MATCH_DAYS = 1;
const SALARY_MATCH_DAYS = 3;
const SALARY_TOLERANCE = 0.1;

export const matchDaysFor = (kind?: TransactionKind) => (kind === "salary" ? SALARY_MATCH_DAYS : SMS_MATCH_DAYS);

const dayGap = (at: string, day: string) => Math.abs(daysUntil(at, day));

const amountGap = (a: number, b: number) => Math.abs(toPaise(a) - toPaise(b));

export function isNearSalary(amount: number, expected: number) {
  return amountGap(amount, expected) <= toPaise(expected) * SALARY_TOLERANCE;
}

const amountFits = (amount: number, expected: number, kind?: TransactionKind) => (kind === "salary" ? isNearSalary(amount, expected) : amountGap(amount, expected) === 0);

type Movement = { accountId: string; direction: "debit" | "credit"; amount: number };

const isOn = (entry: Transaction, { accountId, direction }: Movement) =>
  entry.target.collection === "bankAccounts" && entry.target.id === accountId && entry.direction === direction && entry.amount !== undefined;

const digits = (value = "") => value.replace(/\D/g, "");

const namesAccount = (counterparty: string | undefined, number: string | undefined) => Boolean(counterparty && /^\d{3,}$/.test(counterparty) && digits(number).endsWith(counterparty));

export type SmsLeg = Movement & { on: string; kind: TransactionKind; otherNumber?: string };

export type SameAnswer = { sameAs?: readonly string[]; notSame?: readonly string[]; included?: readonly string[]; notIncluded?: readonly string[] };

export const isFreeSms = (entry: Transaction) => entry.source === "sms" && !entry.idempotencyKey;

export function smsCandidates(transactions: readonly Transaction[], leg: SmsLeg): Transaction[] {
  return transactions
    .filter((entry) => isFreeSms(entry) && isOn(entry, leg) && amountFits(entry.amount!, leg.amount, leg.kind) && dayGap(entry.at, leg.on) <= matchDaysFor(leg.kind))
    .sort((a, b) => amountGap(a.amount!, leg.amount) - amountGap(b.amount!, leg.amount) || dayGap(a.at, leg.on) - dayGap(b.at, leg.on) || newestFirst(a, b));
}

function isSureSms(entry: Transaction, leg: SmsLeg) {
  return leg.kind !== "salary" && namesAccount(entry.counterparty, leg.otherNumber);
}

export const surelySame = (candidates: readonly Transaction[], leg: SmsLeg) => candidates.length === 1 && isSureSms(candidates[0], leg);

export function smsQuestions(transactions: readonly Transaction[], legs: readonly SmsLeg[], answers: Readonly<Record<string, "same" | "different">>): Transaction[] {
  const questions: Transaction[] = [];
  for (const leg of legs) {
    const candidates = smsCandidates(transactions, leg);
    for (const entry of candidates) {
      if (surelySame(candidates.filter(({ id }) => answers[id] !== "different"), leg)) break;
      if (questions.includes(entry)) continue;
      questions.push(entry);
      if (answers[entry.id] !== "different") break;
    }
  }
  return questions;
}

export function acceptsSms(entry: Transaction, leg: SmsLeg) {
  return isFreeSms(entry) && isOn(entry, leg) && (leg.kind === "salary" || amountFits(entry.amount!, leg.amount, leg.kind));
}
