import type { BankAccount, CreditCard, DebitCard } from "@/lib/types";
import type { ParsedSms, SmsTarget } from "@/lib/sms/types";
import { ownsIssuer, smsIssuers } from "@/lib/sms/senders";

export type SmsOwners = { bankAccounts: BankAccount[]; creditCards: CreditCard[]; debitCards: DebitCard[] };

export const targetKey = ({ type, id }: SmsTarget) => `${type}:${id}`;

export async function ownersKeyOf({ bankAccounts, creditCards, debitCards }: SmsOwners) {
  const source = JSON.stringify(
    [
      ...bankAccounts.map(({ id, bank, bankName, accountNumber }) => ["bank", id, bank, bankName, accountNumber]),
      ...creditCards.map(({ id, bank, bankName, number }) => ["card", id, bank, bankName, number]),
      ...debitCards.map(({ id, accountId, number }) => ["debit", id, accountId, number]),
    ]
      .map((fields) => JSON.stringify(fields))
      .sort()
  );
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source)));
  return Array.from(digest.slice(0, 16), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const endsWith = (number: string, tail: string) => number.replace(/\D/g, "").endsWith(tail);

export function matchTarget({ issuer: issuerId, kind, tail }: Pick<ParsedSms, "issuer" | "kind" | "tail">, owners: SmsOwners): SmsTarget | null {
  const issuer = smsIssuers.find(({ id }) => id === issuerId);
  if (!issuer || tail.length < 3) return null;
  const accounts = owners.bankAccounts.filter((account) => ownsIssuer(account, issuer));
  const matches: SmsTarget[] = [];

  if (kind === "account") {
    for (const { id, accountNumber } of accounts) if (endsWith(accountNumber, tail)) matches.push({ type: "bank", id });
  }
  if (kind === "credit-card" || kind === "card") {
    for (const card of owners.creditCards) if (ownsIssuer(card, issuer) && endsWith(card.number, tail)) matches.push({ type: "card", id: card.id });
  }
  if (kind === "debit-card" || kind === "card") {
    for (const card of owners.debitCards) {
      if (endsWith(card.number, tail) && accounts.some(({ id }) => id === card.accountId)) matches.push({ type: "bank", id: card.accountId });
    }
  }
  return matches.length === 1 ? matches[0] : null;
}
