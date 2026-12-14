import { redactString } from "@/lib/security/logger";

const MARK = "[redacted]";
const MAX_MESSAGE = 300;
const MAX_STACK_LINES = 8;
const MAX_STACK = 1500;

const RULES: [RegExp, string][] = [
  [/\b(pass(?:word|phrase|wd)?|pwd|secret|token|api[-_ ]?key|key|auth\w*|cvv|cvc|pin|otp|recovery\w*|salt|cookie|session\w*)(["']?\s*[:=]\s*)("[^"]*"|'[^']*'|["']?[^\s"',;&]+)/gi, `$1$2${MARK}`],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, `$1 ${MARK}`],
  [/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g, MARK],
  [/\b(https?:\/\/[^\s?#"'<>()]*)\?[^\s#"'<>()]*/gi, `$1?${MARK}`],
  [/(\/[^\s?#"'<>()]*)\?[^\s#"'<>()]+/g, `$1?${MARK}`],
  [/#k=[A-Za-z0-9_-]+/g, `#${MARK}`],
  [/\/s\/[A-Za-z0-9_-]{16,}/g, `/s/${MARK}`],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, MARK],
  [/(?:₹|Rs\.?|INR|USD|\$|€|£)\s?\d[\d,]*(?:\.\d+)?/gi, MARK],
  [/\b\d[\d,]*(?:\.\d+)?\s?(?:INR|Rs\.?|rupees?)\b/gi, MARK],
  [/(?<![\w.])\+?\d(?:[\s-]?\d){7,}(?![\w])/g, MARK],
  [/\b[A-Za-z0-9_+/=-]{32,}\b/g, MARK],
];

const FILE_NAME = /[^\s"'/\\:][^"'/\\:\n]*\.(pdf|jpe?g|png|webp|heic|heif|gif|docx?|xlsx?|csv|txt)\b/gi;
const QUOTED = /(\b(?:reading|setting|evaluating|column|relation|table|function|constraint)\s+)?("[^"\n]*"|(?<![A-Za-z0-9])'[^'\n]*'(?![A-Za-z0-9]))/g;
const MIXED_ID = /\b(?=\w*\d)(?=\w*[A-Za-z])(?!PGRST\d+\b)\w{6,}\b/g;
const DIGITS = /(\b(?:status|http|code)(?: code)?[\s:=]+)?(?<!\w)\d[\d,]{2,}(?:\.\d+)?/gi;
const STACK_FRAME = /^at\s|:\d+:\d+\)?$/;

function redactProse(value: string): string {
  return redactText(value)
    .replace(FILE_NAME, `${MARK}.$1`)
    .replace(QUOTED, (whole: string, label: string | undefined, quoted: string) => (label && /^.[A-Za-z_$][A-Za-z_$]*.$/.test(quoted) ? whole : `${label ?? ""}${MARK}`))
    .replace(/[^\s@]+@[^\s@]+/g, MARK)
    .replace(MIXED_ID, MARK)
    .replace(DIGITS, (whole: string, label: string | undefined) => (label && /\D\d{3}$/.test(whole) ? whole : `${label ?? ""}${MARK}`));
}

export function redactText(value: string): string {
  let out = value;
  for (const [pattern, replacement] of RULES) out = out.replace(pattern, replacement);
  return redactString(out);
}

export function redactMessage(value: string): string {
  const out = redactProse(value).replace(/\s+/g, " ").trim();
  return out.length > MAX_MESSAGE ? `${out.slice(0, MAX_MESSAGE)}…` : out;
}

export function trimStack(stack: string | undefined): string | undefined {
  if (!stack) return undefined;
  const lines = stack.split("\n").slice(0, MAX_STACK_LINES + 1).map((line) => (STACK_FRAME.test(line.trim()) ? redactText : redactProse)(line.trim()).replace(/^(.{200}).+$/, "$1…"));
  const out = lines.join("\n");
  return out.length > MAX_STACK ? `${out.slice(0, MAX_STACK)}…` : out;
}
