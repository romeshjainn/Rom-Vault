import type { SmsDirection, SmsDraft, SmsHint, SmsParser, SmsTargetKind } from "@/lib/sms/types";

export const AMOUNT = "(?:Rs\\.?|INR|\\u20B9)\\s*:?\\s*([0-9][0-9,]*(?:\\.[0-9]{1,2})?)";
export const TAIL = "(?:\\d{0,6}[Xx*]+)?(\\d{3,18})\\b";
const DATE = "\\d{1,2}[-/]?[A-Za-z]{3}[-/]?\\d{2,4}|\\d{1,2}[-/]\\d{1,2}[-/]\\d{2,4}|\\d{4}-\\d{2}-\\d{2}";
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

const balancePattern = new RegExp(
  [
    "((?:min(?:imum)?|average|avg|monthly|quarterly|outstanding|o\\/s|loan)\\.?\\s*)?",
    "(?:\\b(?:avl|avail|available|avbl|avlbl|clear|closing|updated|net|total)\\b\\.?\\s*)?",
    "\\bbal(?:ance)?\\b(?!\\s*transfer)\\.?",
    "(?:\\s*(?:in|of|for)?\\s*(?:your\\s*)?(?:a\\/c|ac|acct|account)\\.?\\s*(?:no\\.?)?\\s*[Xx*\\d]+)?",
    `[^0-9\\u20B9-]{0,30}?(-\\s*)?${AMOUNT}(\\s*DR\\b)?`,
  ].join(""),
  "gi"
);
const limitPattern = new RegExp(
  `\\b(?:avl|avail|available|avbl|avlbl)\\b\\.?\\s*(?:(?:credit|cr|cash)\\b\\.?\\s*)?(?:lmt|limit)\\b[^0-9\\u20B9]{0,30}?${AMOUNT}`,
  "i"
);
const outstandingPattern = new RegExp(`\\b(?:outstanding|o\\/s)\\b\\s*(?:balance|bal|amount|amt)?[^0-9\\u20B9]{0,20}?${AMOUNT}`, "i");
const slashReference = /\b(?:UPI|IMPS|NEFT|RTGS)[/-](?:[A-Z0-9]+[/-])?([A-Z]{0,6}\d{9,20})\b/i;
const labelledReference =
  /\b(?:UPI|IMPS|NEFT|RTGS|UTR|RRN|Ref(?:erence)?|Refno|Txn|Transaction)\b[\s.:#-]*(?:Ref(?:erence)?\b)?[\s.:#-]*(?:(?:no|num|number|id)\b)?[\s.:#-]*((?=[A-Z0-9]*\d{6})[A-Z0-9]{8,22})\b/i;
const counterpartyPattern = new RegExp(
  `\\b(?:to|from|by|in|and)\\s+(?:beneficiary\\s+|linked\\s+)?(?:[A-Za-z]+\\s+(?:Bank\\s+)?)?(?:a\\/c|ac|acct|account)\\.?\\s*(?:no\\.?\\s*|ending\\s*)?${TAIL}`,
  "gi"
);

export function toAmount(value: string | undefined) {
  if (!value) return undefined;
  const amount = Number(value.replace(/,/g, ""));
  return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : undefined;
}

export function findBalance(text: string) {
  for (const match of text.matchAll(balancePattern)) {
    if (!match[1]) return match[2] || match[4] ? undefined : toAmount(match[3]);
  }
  return undefined;
}

export const findLimit = (text: string) => toAmount(limitPattern.exec(text)?.[1]);

export const findOutstanding = (text: string) => toAmount(outstandingPattern.exec(text)?.[1]);

export function findReference(text: string) {
  return (slashReference.exec(text)?.[1] ?? labelledReference.exec(text)?.[1])?.toUpperCase();
}

export function findCounterparty(text: string, ownTail: string) {
  for (const match of text.matchAll(counterpartyPattern)) {
    const tail = match[1].slice(-6);
    if (!tail.endsWith(ownTail) && !ownTail.endsWith(tail)) return tail;
  }
  return undefined;
}

const ATM = /\b(?:cash\s+)?withdrawn\b|\bwithdrawal\b|\bATM\s*(?:wdl|cash)\b/i;
const SALARY = /\bsalary\b/i;
const BANK_TRANSFER = /\b(?:NEFT|IMPS|RTGS|NACH|ACH)\b/i;

export function findHint(text: string, direction: SmsDirection | undefined): SmsHint | undefined {
  if (direction === "debit" && ATM.test(text)) return "atm";
  if (direction !== "credit") return undefined;
  if (SALARY.test(text)) return "salary";
  return BANK_TRANSFER.test(text) ? "bank-transfer" : undefined;
}

function midnightOf(value: string) {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const named = /^(\d{1,2})[-/]?([A-Za-z]{3})[-/]?(\d{2,4})$/.exec(value);
  const numeric = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/.exec(value);
  const found = iso ? [iso[3], iso[2], iso[1]] : (named ?? numeric)?.slice(1);
  if (!found) return null;
  const day = Number(found[0]);
  const month = named ? MONTHS.indexOf(found[1].toLowerCase()) + 1 : Number(found[1]);
  const year = found[2].length === 2 ? 2000 + Number(found[2]) : Number(found[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return Date.UTC(year, month - 1, day) - IST_OFFSET_MS;
}

export function findTime(text: string, received: number, asOfDate = false) {
  const pattern = new RegExp(`\\b(${DATE})(?:[\\s,:]*(?:at\\s+)?(\\d{1,2}):(\\d{2})(?::(\\d{2}))?\\s*([AP]M\\b)?)?`, "gi");
  for (const match of text.matchAll(pattern)) {
    const midnight = midnightOf(match[1]);
    if (midnight === null) continue;
    if (asOfDate) return Math.min(midnight + DAY_MS - 1, received);
    if (!match[2]) continue;
    let hour = Number(match[2]);
    if (hour > 23 || Number(match[3]) > 59) continue;
    if (match[5]) hour = (hour % 12) + (match[5].toLowerCase() === "pm" ? 12 : 0);
    const at = midnight + (hour * 3600 + Number(match[3]) * 60 + Number(match[4] ?? 0)) * 1000;
    if (at <= received && received - at <= 2 * DAY_MS) return at;
  }
  return received;
}

export type SmsTemplate = {
  kind: SmsTargetKind;
  direction?: SmsDirection;
  pattern: string;
  groups: { tail: number; amount?: number; merchant?: number; balance?: number };
  asOfDate?: boolean;
};

export function withBalances(draft: SmsDraft, text: string): SmsDraft {
  const isCard = draft.kind === "credit-card" || draft.kind === "card";
  return {
    ...draft,
    ...(draft.kind !== "credit-card" && { balance: draft.balance ?? findBalance(text) }),
    ...(isCard && { availableLimit: findLimit(text), outstanding: findOutstanding(text) }),
  };
}

export function templateParser(issuer: string, templates: SmsTemplate[]): SmsParser {
  const compiled = templates.map((template) => ({
    ...template,
    regex: new RegExp(template.pattern.split("{AMT}").join(AMOUNT).split("{TAIL}").join(TAIL).split("{DATE}").join(`(?:${DATE})`), "i"),
  }));
  return {
    issuer,
    parse(text) {
      for (const { kind, direction, regex, groups, asOfDate } of compiled) {
        const match = regex.exec(text);
        if (!match) continue;
        const merchant = groups.merchant ? match[groups.merchant]?.trim().slice(0, 80) : undefined;
        return withBalances(
          {
            kind,
            direction,
            asOfDate,
            tail: match[groups.tail].slice(-6),
            amount: groups.amount ? toAmount(match[groups.amount]) : undefined,
            balance: groups.balance ? toAmount(match[groups.balance]) : undefined,
            ...(merchant && { merchant }),
          },
          text
        );
      }
      return null;
    },
  };
}
