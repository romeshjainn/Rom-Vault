import { getStrength, passwordReuseKey } from "@/lib/password-health";
import type { PasswordCheck } from "@/lib/types";

export const SEALED_FIELDS: Readonly<Record<string, readonly string[]>> = {
  credentials: ["password"],
  debitCards: ["number"],
  creditCards: ["number"],
  bankAccounts: ["accountNumber"],
};

const PASSWORD_PLACEHOLDER = "•".repeat(12);

export function sealedFieldsOf(collection: string): readonly string[] {
  return SEALED_FIELDS[collection] ?? [];
}

export function isSealedField(collection: string, field: string) {
  return sealedFieldsOf(collection).includes(field);
}

export function placeholderFor(field: string, value: string): string {
  if (!value) return "";
  if (field === "password") return PASSWORD_PLACEHOLDER;
  let hide = Math.max(0, (value.match(/\d/g)?.length ?? 0) - 4);
  return value.replace(/\d/g, (digit) => (hide-- > 0 ? "•" : digit));
}

export function checkPassword(password: string): PasswordCheck {
  const { weak, feedback } = getStrength(password);
  return { weak, feedback, reuseKey: passwordReuseKey(password) };
}
