import { getStrength, passwordReuseKey } from "@/lib/password-health";
import type { PasswordCheck } from "@/lib/types";

export const SEALED_FIELDS: Readonly<Record<string, readonly string[]>> = {
  credentials: ["password"],
  debitCards: ["number", "cvv", "pin"],
  creditCards: ["number", "cvv", "pin"],
  bankAccounts: ["accountNumber"],
};

const PASSWORD_PLACEHOLDER = "•".repeat(12);
const CODE_PLACEHOLDER = "•".repeat(4);

export function sealedFieldsOf(collection: string): readonly string[] {
  return SEALED_FIELDS[collection] ?? [];
}

export function isSealedField(collection: string, field: string) {
  return sealedFieldsOf(collection).includes(field);
}

export function placeholderFor(field: string, value: string): string {
  if (!value) return "";
  if (field === "password") return PASSWORD_PLACEHOLDER;
  if (field === "cvv" || field === "pin") return CODE_PLACEHOLDER;
  let hide = Math.max(0, (value.match(/\d/g)?.length ?? 0) - 4);
  return value.replace(/\d/g, (digit) => (hide-- > 0 ? "•" : digit));
}

export function checkPassword(password: string): PasswordCheck {
  const { weak, feedback } = getStrength(password);
  return { weak, feedback, reuseKey: passwordReuseKey(password) };
}
