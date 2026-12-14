import { todayIso } from "@/lib/format";
import { isBlank, numericInput, type FieldMeta, type ValidateOptions, type ValidationError } from "@/lib/validation/types";

export type CardNetworkId = "visa" | "mastercard" | "rupay" | "amex" | "diners" | "discover" | "jcb" | "unionpay";

export const cardNetworkLabels: Record<CardNetworkId, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  rupay: "RuPay",
  amex: "American Express",
  diners: "Diners Club",
  discover: "Discover",
  jcb: "JCB",
  unionpay: "UnionPay",
};

const NETWORK_LENGTHS: Record<CardNetworkId, number[]> = {
  visa: [13, 16, 19],
  mastercard: [16],
  rupay: [16],
  amex: [15],
  diners: [14, 15, 16, 17, 18, 19],
  discover: [16, 17, 18, 19],
  jcb: [16, 17, 18, 19],
  unionpay: [16, 17, 18, 19],
};

export const CARD_NUMBER_MAX_DIGITS = 19;

export function cardDigits(value: string) {
  return value.replace(/\D/g, "");
}

const NETWORK_RULES: [CardNetworkId, (digits: string) => boolean][] = [
  ["amex", (digits) => /^3[47]/.test(digits)],
  ["visa", (digits) => /^4/.test(digits)],
  ["mastercard", (digits) => /^5[1-5]/.test(digits)],
  [
    "mastercard",
    (digits) => {
      if (!/^2/.test(digits)) return false;
      if (digits.length < 4) return /^2[2-7]/.test(digits);
      const prefix = Number(digits.slice(0, 4));
      return prefix >= 2221 && prefix <= 2720;
    },
  ],
  ["rupay", (digits) => /^(60|65|81|82|508)/.test(digits)],
  ["discover", (digits) => /^64[4-9]/.test(digits)],
  ["unionpay", (digits) => /^62/.test(digits)],
  ["diners", (digits) => /^(30[0-5]|3095|3[689])/.test(digits)],
  ["jcb", (digits) => /^35(2[89]|[3-8]\d)/.test(digits)],
];

export function matchingCardNetworks(value: string): CardNetworkId[] {
  const digits = cardDigits(value);
  return NETWORK_RULES.filter(([, matches]) => matches(digits)).map(([network]) => network);
}

export function detectCardNetwork(value: string): CardNetworkId | null {
  return matchingCardNetworks(value)[0] ?? null;
}

export function luhnValid(value: string) {
  const digits = cardDigits(value);
  if (!digits) return false;
  let sum = 0;
  for (let index = 0; index < digits.length; index++) {
    let digit = Number(digits[digits.length - 1 - index]);
    if (index % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

export function maxCardDigits(network: CardNetworkId | null) {
  return network ? Math.max(...NETWORK_LENGTHS[network]) : CARD_NUMBER_MAX_DIGITS;
}

export function formatCardNumber(value: string) {
  const network = detectCardNetwork(value);
  const digits = cardDigits(value).slice(0, maxCardDigits(network));
  if (network === "amex") return [digits.slice(0, 4), digits.slice(4, 10), digits.slice(10)].filter(Boolean).join(" ");
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
}

export function normalizeCardNumber(value: string) {
  return cardDigits(value);
}

export function maskCardNumber(value: string) {
  const digits = cardDigits(value);
  return `•••• ${digits.slice(-4).padStart(4, "•")}`;
}

export function validateCardNumber(value: string, { required = false }: ValidateOptions = {}): ValidationError {
  if (isBlank(value)) return required ? "Enter the card number" : null;
  if (/[^\d\s-]/.test(value)) return "Card numbers contain digits only";
  const digits = cardDigits(value);
  const network = detectCardNetwork(digits);
  const lengths = network ? NETWORK_LENGTHS[network] : null;
  if (lengths && !lengths.includes(digits.length)) {
    return `${cardNetworkLabels[network!]} card numbers are ${lengths.join(", ").replace(/, (\d+)$/, " or $1")} digits`;
  }
  if (!lengths && (digits.length < 12 || digits.length > CARD_NUMBER_MAX_DIGITS)) return "Card numbers are 12 to 19 digits";
  return luhnValid(digits) ? null : "That card number isn't valid. Check for a typo";
}

export const cardNumberField: FieldMeta = {
  input: numericInput({ autoComplete: "cc-number", maxLength: 23, placeholder: "1234 5678 9012 3456" }),
  hint: "The long number on the front or back of the card",
};

export const CARD_EXPIRY_MAX_YEARS = 20;

export function formatCardExpiryInput(value: string) {
  let digits = value.replace(/\D/g, "");
  if (/^[2-9]/.test(digits)) digits = `0${digits}`;
  digits = digits.slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

export function normalizeCardExpiry(value: string) {
  const match = /^\s*(\d{1,2})\s*[/\-.\s]?\s*(\d{2}|\d{4})\s*$/.exec(value);
  if (!match) return null;
  const month = Number(match[1]);
  if (match[1].length === 1 && !/[/\-.\s]/.test(value.trim())) return null;
  if (month < 1 || month > 12) return null;
  return `${String(month).padStart(2, "0")}/${match[2].slice(-2)}`;
}

export function validateCardExpiry(
  value: string,
  { required = false, today = todayIso(), maxYears = CARD_EXPIRY_MAX_YEARS }: ValidateOptions & { today?: string; maxYears?: number } = {}
): ValidationError {
  if (isBlank(value)) return required ? "Enter the expiry date" : null;
  if (!/^\s*\d{2}\s*\/\s*\d{2}\s*$/.test(value)) return "Use MM/YY, like 08/29";
  const [month, year] = value.split("/").map((part) => Number(part.trim()));
  if (month < 1 || month > 12) return "Month must be between 01 and 12";
  const [ty, tm] = today.split("-").map(Number);
  const months = (2000 + year) * 12 + month - (ty * 12 + tm);
  if (months < 0) return "This card has expired";
  return months > maxYears * 12 ? "That expiry is too far in the future" : null;
}

export const cardExpiryField: FieldMeta = {
  input: numericInput({ autoComplete: "cc-exp", maxLength: 5, placeholder: "MM/YY" }),
  hint: "MM/YY, as printed on the card",
};

export function cvvLength(network: CardNetworkId | null | undefined) {
  return network === "amex" ? 4 : network ? 3 : null;
}

export function validateCvv(value: string, network?: CardNetworkId | null, { required = false }: ValidateOptions = {}): ValidationError {
  if (isBlank(value)) return required ? "Enter the CVV" : null;
  const cvv = value.trim();
  if (!/^\d+$/.test(cvv)) return "CVV contains digits only";
  const expected = cvvLength(network);
  if (expected === null) return cvv.length === 3 || cvv.length === 4 ? null : "CVV is 3 or 4 digits";
  return cvv.length === expected ? null : `CVV is ${expected} digits${network === "amex" ? " on American Express cards" : ""}`;
}

export const cvvField: FieldMeta = {
  input: numericInput({ autoComplete: "off", maxLength: 4, placeholder: "•••" }),
  hint: "3 digits on the back, or 4 on the front for American Express",
};

export const CIBIL_MIN = 300;
export const CIBIL_MAX = 900;

export function validateCibilScore(value: string, { required = false }: ValidateOptions = {}): ValidationError {
  if (isBlank(value)) return required ? "Enter your CIBIL score" : null;
  if (!/^\d+$/.test(value.trim())) return "CIBIL score contains digits only";
  const score = Number(value);
  return score >= CIBIL_MIN && score <= CIBIL_MAX ? null : `CIBIL score is between ${CIBIL_MIN} and ${CIBIL_MAX}`;
}

export function validateCardPin(value: string, { required = false }: ValidateOptions = {}): ValidationError {
  if (isBlank(value)) return required ? "Enter the PIN" : null;
  const pin = value.trim();
  if (!/^\d+$/.test(pin)) return "PIN contains digits only";
  return pin.length === 4 || pin.length === 6 ? null : "PIN is 4 or 6 digits";
}

export const cardPinField: FieldMeta = {
  input: numericInput({ autoComplete: "off", maxLength: 6, placeholder: "••••" }),
  hint: "4 or 6 digits",
};
