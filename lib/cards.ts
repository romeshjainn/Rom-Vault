import type { BankAccount, BankId, CardNetwork, CreditCard, CustomField, DebitCard } from "@/lib/types";
import { banks, bankNameOf } from "@/lib/banks";
import { daysUntil, expiryTone, lastFour, todayIso, type ExpiryTone } from "@/lib/format";
import {
  cardNetworkLabels,
  detectCardNetwork,
  formatCardNumber as formatCardDigits,
  normalizeCardExpiry,
  validateCardExpiry,
  validateCardNumber,
} from "@/lib/validation/card";
import { validateCustomField } from "@/lib/validation/text";

export const networkLabels: Record<CardNetwork, string> = cardNetworkLabels;

export const networkShortLabels: Record<CardNetwork, string> = { ...cardNetworkLabels, amex: "Amex", diners: "Diners" };

export const cardTiers = ["Classic", "Gold", "Platinum", "Signature", "Select", "Business"];

export type CardFace = {
  bank: BankId;
  bankName: string;
  holder: string;
  number: string;
  expiry: string;
  network?: CardNetwork;
  tier: string;
  contactless: boolean;
};

export function debitCardFace(card: DebitCard, account?: BankAccount): CardFace {
  return {
    bank: account?.bank ?? "other",
    bankName: account ? bankNameOf(account.bank, account.bankName) : banks.other.name,
    holder: account?.holder ?? "",
    number: card.number,
    expiry: card.expiry,
    network: card.network,
    tier: card.tier,
    contactless: card.contactless,
  };
}

export function creditCardFace(card: CreditCard): CardFace {
  return { ...card, bankName: bankNameOf(card.bank, card.bankName) };
}

export function detectNetwork(number: string): CardNetwork | null {
  return detectCardNetwork(number);
}

export function formatCardNumber(value: string) {
  return formatCardDigits(value);
}

export function isValidExpiry(expiry: string) {
  return normalizeCardExpiry(expiry) === expiry;
}

export type CardExpiry = { tone: ExpiryTone; label: string };

export function getCardExpiry(expiry: string, today = todayIso()): CardExpiry | null {
  if (!isValidExpiry(expiry)) return null;
  const [month, year] = expiry.split("/").map(Number);
  const [ty, tm] = today.split("-").map(Number);
  const monthsLeft = (2000 + year) * 12 + month - (ty * 12 + tm);
  if (monthsLeft < 0) return { tone: "expired", label: "Expired" };
  const tone = expiryTone(daysUntil(cardExpiryIso(expiry)!, today));
  if (tone !== "valid") return { tone, label: monthsLeft === 0 ? "Expires this month" : monthsLeft === 1 ? "Expires next month" : `Expires in ${monthsLeft} months` };
  return { tone: "valid", label: `Valid till ${expiry}` };
}

export function cardExpiryIso(expiry: string) {
  if (!isValidExpiry(expiry)) return undefined;
  const [month, year] = expiry.split("/").map(Number);
  const last = new Date(Date.UTC(2000 + year, month, 0)).getUTCDate();
  return `${2000 + year}-${String(month).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
}

export function cardDetailsText(face: CardFace, nickname: string) {
  return [`${nickname} · ${face.bankName}`, face.number && `Card ending ${lastFour(face.number)}`, face.expiry && `Expiry ${face.expiry}`, face.holder && `Name ${face.holder}`]
    .filter(Boolean)
    .join("\n");
}

export type CardBasicsErrors = { number?: string; expiry?: string };

export type CardBasics = { number: string; expiry: string };

export function validateCardBasics({ number, expiry }: CardBasics, saved?: CardBasics, today = todayIso(), required = true): CardBasicsErrors {
  const digits = number.replace(/\D/g, "");
  const keptNumber = Boolean(saved) && digits === saved?.number.replace(/\D/g, "");
  const keptExpiry = Boolean(saved) && expiry === saved?.expiry;
  const numberError = keptNumber && digits
    ? digits.length >= 12 && digits.length <= 19
      ? null
      : "Card numbers are 12 to 19 digits"
    : validateCardNumber(number, { required });
  const expiryError =
    keptExpiry && isValidExpiry(expiry) ? null : validateCardExpiry(expiry, { required, today });
  return { number: numberError ?? undefined, expiry: expiryError ?? undefined };
}

export type CustomFieldsProblem = { index: number; part: "name" | "value"; message: string };

export function validateCustomFields(fields: CustomField[]): CustomFieldsProblem | null {
  for (const [index, field] of fields.entries()) {
    const errors = validateCustomField({ label: field.label, value: field.value });
    if (errors.label) return { index, part: "name", message: `Custom field ${index + 1}: ${errors.label}` };
    if (errors.value) return { index, part: "value", message: `Custom field ${index + 1}: ${errors.value}` };
  }
  return null;
}
