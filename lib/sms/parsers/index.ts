import type { ParsedSms, SmsMessage, SmsParser } from "@/lib/sms/types";
import { isIgnored, normalizeSms } from "@/lib/sms/classify";
import { axisParser } from "@/lib/sms/parsers/axis";
import { hdfcParser } from "@/lib/sms/parsers/hdfc";
import { iciciParser } from "@/lib/sms/parsers/icici";
import { kotakParser } from "@/lib/sms/parsers/kotak";
import { parseGeneric } from "@/lib/sms/parsers/other";
import { sbiParser } from "@/lib/sms/parsers/sbi";
import { findCounterparty, findHint, findReference, findTime } from "@/lib/sms/parsers/shared";
import { issuerOfSender } from "@/lib/sms/senders";

const parsers = new Map<string, SmsParser>(
  [hdfcParser, sbiParser, iciciParser, axisParser, kotakParser].map((parser) => [parser.issuer, parser])
);

export function parseSms({ address, body, date }: SmsMessage): ParsedSms | null {
  const issuer = issuerOfSender(address);
  if (!issuer) return null;
  const text = normalizeSms(body);
  if (isIgnored(text)) return null;
  const draft = parsers.get(issuer.id)?.parse(text) ?? parseGeneric(text);
  if (!draft) return null;
  const { asOfDate, ...fields } = draft;
  const hint = findHint(text, draft.direction);
  return {
    ...fields,
    issuer: issuer.id,
    at: findTime(text, date, asOfDate),
    reference: findReference(text),
    counterparty: findCounterparty(text, draft.tail),
    ...(hint ? { hint } : {}),
  };
}
