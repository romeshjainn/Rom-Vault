import type { Credential } from "@/lib/types";

const REUSE_SALT = Array.from(globalThis.crypto.getRandomValues(new Uint32Array(2)));

export const strengthLabels = ["Very weak", "Weak", "Fair", "Strong", "Very strong"];

export const PASSWORD_MAX_AGE_DAYS = 365;

const LONG_PASSPHRASE = 20;
const VERY_LONG_PASSPHRASE = 28;
const PASSPHRASE_MIN_DISTINCT = 8;

const DAY_MS = 86_400_000;

const COMMON_WORDS = [
  "password",
  "passw0rd",
  "qwerty",
  "asdfgh",
  "zxcvbn",
  "letmein",
  "welcome",
  "admin",
  "login",
  "iloveyou",
  "monkey",
  "dragon",
  "master",
  "sunshine",
  "princess",
  "football",
  "cricket",
  "baseball",
  "shadow",
  "superman",
  "trustno1",
  "secret",
  "abc123",
  "123456",
  "111111",
  "000000",
];

const LEET: Record<string, string> = { "@": "a", "4": "a", "0": "o", "1": "i", "!": "i", "3": "e", "$": "s", "5": "s", "7": "t" };

const SEQUENCES = ["abcdefghijklmnopqrstuvwxyz", "0123456789", "qwertyuiop", "asdfghjkl", "zxcvbnm"];

export type StrengthResult = { score: number; label: string; weak: boolean; feedback: string | null };

function deleet(value: string) {
  return [...value.toLowerCase()].map((char) => LEET[char] ?? char).join("");
}

function hasRun(value: string, size: number) {
  const lower = value.toLowerCase();
  for (let i = 0; i + size <= lower.length; i++) {
    const chunk = lower.slice(i, i + size);
    if (new Set(chunk).size === 1) return true;
    if (SEQUENCES.some((seq) => seq.includes(chunk) || [...seq].reverse().join("").includes(chunk))) return true;
  }
  return false;
}

function commonWordIn(password: string) {
  const plain = password.toLowerCase();
  const normalized = deleet(password);
  return COMMON_WORDS.find((word) => plain.includes(word) || normalized.includes(word));
}

export function getStrength(password: string): StrengthResult {
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((rule) => rule.test(password)).length;
  const length = [...password].length;
  let score = 0;
  if (length >= 8) score++;
  if (length >= 12 && classes >= 3) score++;
  if (length >= 16 && classes >= 3) score++;
  if (length >= 20 && classes === 4) score++;
  if (classes < 3 && new Set(password).size >= PASSPHRASE_MIN_DISTINCT) {
    if (length >= LONG_PASSPHRASE) score++;
    if (length >= VERY_LONG_PASSPHRASE) score++;
  }

  let feedback: string | null = null;
  if (length > 0 && length < 12) feedback = "Use at least 12 characters.";
  else if (length > 0 && classes < 3 && length < 20) feedback = "Mix in uppercase letters, numbers or symbols, or make it longer.";

  const common = commonWordIn(password);
  if (common) {
    const remainder = length - common.length;
    score = remainder < 8 ? Math.min(score, 1) : Math.max(0, score - 1);
    feedback = "Avoid common words and patterns like “password” or “123456”.";
  } else if (hasRun(password, 4)) {
    score = Math.max(0, score - 1);
    feedback = "Avoid sequences like “abcd” or “1234” and repeated characters.";
  }
  if (length > 0 && new Set(password).size <= 3) {
    score = 0;
    feedback = "Use more different characters.";
  }

  return { score, label: strengthLabels[score], weak: score <= 1, feedback: score >= 3 ? null : feedback };
}

export type CredentialHealth = {
  weak: boolean;
  reused: boolean;
  old: boolean;
  reusedWith: string[];
  ageDays: number | null;
};

export type PasswordHealthReport = {
  byId: Map<string, CredentialHealth>;
  weak: number;
  reused: number;
  old: number;
  atRisk: number;
  attention: number;
};

export function passwordAgeDays(changedAt: string | undefined, now = Date.now()) {
  if (!changedAt) return null;
  const time = Date.parse(changedAt);
  if (Number.isNaN(time)) return null;
  return Math.max(0, Math.floor((now - time) / DAY_MS));
}

export function getPasswordHealth(credentials: Credential[], now = Date.now()): PasswordHealthReport {
  const uses = new Map<string, string[]>();
  const reuseKeyOf = (c: Credential) => c.passwordCheck?.reuseKey ?? passwordReuseKey(c.password);
  credentials.forEach((c) => {
    if (!c.password) return;
    const key = reuseKeyOf(c);
    uses.set(key, [...(uses.get(key) ?? []), c.id]);
  });
  const byId = new Map<string, CredentialHealth>();
  let weak = 0;
  let reused = 0;
  let old = 0;
  let atRisk = 0;
  let attention = 0;
  credentials.forEach((c) => {
    const ageDays = passwordAgeDays(c.passwordChangedAt, now);
    const reusedWith = c.password ? (uses.get(reuseKeyOf(c)) ?? []).filter((id) => id !== c.id) : [];
    const health: CredentialHealth = {
      weak: Boolean(c.password) && (c.passwordCheck?.weak ?? getStrength(c.password).weak),
      reused: reusedWith.length > 0,
      old: Boolean(c.password) && ageDays !== null && ageDays > PASSWORD_MAX_AGE_DAYS,
      reusedWith,
      ageDays,
    };
    if (health.weak) weak++;
    if (health.reused) reused++;
    if (health.old) old++;
    if (health.weak || health.reused) atRisk++;
    if (health.weak || health.reused || health.old) attention++;
    byId.set(c.id, health);
  });
  return { byId, weak, reused, old, atRisk, attention };
}

export type HealthIssue = "weak" | "reused" | "old";

export function healthIssues(health?: Pick<CredentialHealth, "weak" | "reused" | "old">): HealthIssue[] {
  if (!health) return [];
  return (["weak", "reused", "old"] as const).filter((issue) => health[issue]);
}

export function needsAttention(health?: Pick<CredentialHealth, "weak" | "reused" | "old">) {
  return healthIssues(health).length > 0;
}

export function findReuse(password: string, credentials: Pick<Credential, "id" | "name" | "password" | "passwordCheck">[], selfId?: string) {
  if (!password) return [];
  const key = passwordReuseKey(password);
  return credentials.filter((c) => c.id !== selfId && Boolean(c.password) && (c.passwordCheck?.reuseKey ?? passwordReuseKey(c.password)) === key);
}

export function passwordReuseKey(password: string): string {
  let h1 = 0xdeadbeef ^ REUSE_SALT[0];
  let h2 = 0x41c6ce57 ^ REUSE_SALT[1];
  for (let i = 0; i < password.length; i++) {
    const code = password.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(36)}${(h1 >>> 0).toString(36)}`;
}
