import { formatDate, todayIso } from "@/lib/format";
import { isBlank, type ValidateOptions, type ValidationError } from "@/lib/validation/types";

export const MIN_DATE = "1900-01-01";
export const MAX_DATE = "2200-12-31";
export const MAX_AGE_YEARS = 130;

export function isIsoDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function isYearlessDate(value: string) {
  return /^--\d{2}-\d{2}$/.test(value) && isIsoDate(`2000${value.slice(1)}`);
}

export function dateText(value: string) {
  return isIsoDate(value) || isYearlessDate(value) ? formatDate(value) : value;
}

export function formatDateText(text: string) {
  if (isIsoDate(text.trim())) return formatDate(text.trim());
  const digits = text
    .replace(/^(\d)\D$/, "0$1")
    .replace(/^(\d{2})\D?(\d)\D$/, "$10$2")
    .replace(/\D/g, "")
    .slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join("-");
}

export function parseDateText(text: string, { optionalYear = false } = {}): string | null {
  const trimmed = text.trim();
  if (isIsoDate(trimmed)) return trimmed;
  const match = /^(\d{1,2})[-/. ](\d{1,2})(?:[-/. ](\d{4}))?$/.exec(trimmed);
  if (!match) return null;
  const monthAndDay = `${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
  const date = match[3] ? `${match[3]}-${monthAndDay}` : `--${monthAndDay}`;
  return isIsoDate(date) || (optionalYear && isYearlessDate(date)) ? date : null;
}

function shiftYears(iso: string, years: number) {
  const [year, month, day] = iso.split("-").map(Number);
  return `${String(year + years).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export type DateOptions = ValidateOptions & {
  label?: string;
  notInFuture?: boolean;
  min?: string;
  max?: string;
  today?: string;
};

export function validateDate(
  value: string,
  { required = false, label = "date", notInFuture = false, min = MIN_DATE, max = MAX_DATE, today = todayIso() }: DateOptions = {}
): ValidationError {
  if (isBlank(value)) return required ? `Enter the ${label}` : null;
  const date = value.trim();
  if (!isIsoDate(date)) return `Enter a valid ${label}`;
  if (notInFuture && date > today) return `The ${label} can't be in the future`;
  if (date < min) return `The ${label} looks too far in the past`;
  if (date > max) return `The ${label} looks too far in the future`;
  return null;
}

export function validateIssueDate(value: string, options: ValidateOptions & { today?: string } = {}): ValidationError {
  return validateDate(value, { ...options, label: "issue date", notInFuture: true });
}

export function validateDateOfBirth(value: string, { today = todayIso(), ...options }: ValidateOptions & { today?: string } = {}): ValidationError {
  return validateDate(value, { ...options, today, label: "date of birth", notInFuture: true, min: shiftYears(today, -MAX_AGE_YEARS) });
}

export function validateBirthday(value: string, options: ValidateOptions & { today?: string } = {}): ValidationError {
  return isYearlessDate(value) ? null : validateDate(value, { ...options, label: "birthday", notInFuture: true });
}

export function validateExpiryDate(
  value: string,
  { issuedOn, ...options }: ValidateOptions & { issuedOn?: string; today?: string } = {}
): ValidationError {
  const error = validateDate(value, { ...options, label: "expiry date" });
  if (error) return error;
  return validateExpiryAfterIssue(value, issuedOn);
}

export function validateExpiryAfterIssue(expiresOn: string | undefined, issuedOn: string | undefined): ValidationError {
  if (!expiresOn || !issuedOn || !isIsoDate(expiresOn.trim()) || !isIsoDate(issuedOn.trim())) return null;
  return expiresOn.trim() > issuedOn.trim() ? null : "Expiry date must be after the issue date";
}

export function parseDayOfMonth(value: string | number) {
  const text = String(value).trim();
  return /^\d{1,2}$/.test(text) && Number(text) >= 1 && Number(text) <= 31 ? Number(text) : undefined;
}

export function validateDayOfMonth(value: string | number | undefined, { required = false }: ValidateOptions = {}): ValidationError {
  if (value === undefined || String(value).trim() === "") return required ? "Choose a day of the month" : null;
  return parseDayOfMonth(value) === undefined ? "Day must be between 1 and 31" : null;
}
