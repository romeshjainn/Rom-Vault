import { z } from "zod";
import type { VaultCollection } from "@/lib/supabase/database.types";
import { BackupError } from "./errors";

export const BACKUP_FORMAT = "vault-backup";
export const BACKUP_VERSION = 1;
export const BACKUP_EXTENSION = ".vaultbackup";
export const BACKUP_MIME_TYPE = "application/json";
export const BACKUP_MAX_ITEMS = 100_000;
export const BACKUP_MAX_ATTACHMENTS = 10_000;
export const BACKUP_MAX_ATTACHMENT_BYTES = 26_214_400;

export const BACKUP_COLLECTIONS = [
  "documents",
  "vehicles",
  "bankAccounts",
  "debitCards",
  "creditCards",
  "credentials",
  "contacts",
  "notes",
  "holdings",
  "reminders",
  "transactions",
  "debts",
  "shares",
  "profile",
  "preferences",
] as const satisfies readonly VaultCollection[];

const b64url = z.string().regex(/^[A-Za-z0-9_-]+$/);
const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

const envelopeSchema = z.strictObject({
  v: z.literal(1),
  iv: b64url.max(32),
  ct: b64url,
});

const kdfSchema = z.strictObject({
  alg: z.literal("argon2id"),
  v: z.literal(19),
  memoryKiB: z.number().int(),
  iterations: z.number().int(),
  parallelism: z.number().int(),
  salt: b64url.max(128),
});

const itemSchema = z.strictObject({
  id: z.string().min(1).max(64),
  collection: z.enum(BACKUP_COLLECTIONS),
  envelope: envelopeSchema.extend({ ct: b64url.max(2_900_000) }),
  clientUpdatedAt: z.iso.datetime({ offset: true }).nullable(),
});

const attachmentSchema = z.strictObject({
  id: uuid,
  itemId: z.string().min(1).max(64).nullable(),
  sizeBytes: z.number().int().positive().max(BACKUP_MAX_ATTACHMENT_BYTES),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  wrappedKey: envelopeSchema.extend({ ct: b64url.max(4096) }),
  data: b64url,
});

function uniqueIds(list: { id: string }[]): boolean {
  return new Set(list.map((entry) => entry.id)).size === list.length;
}

export const backupFileSchema = z.strictObject({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  createdAt: z.iso.datetime({ offset: true }),
  userId: z.string().min(1).max(128),
  kdf: kdfSchema,
  wrappedKey: envelopeSchema.extend({ ct: b64url.max(4096) }),
  items: z.array(itemSchema).max(BACKUP_MAX_ITEMS).refine(uniqueIds),
  attachments: z.array(attachmentSchema).max(BACKUP_MAX_ATTACHMENTS).refine(uniqueIds),
  mac: b64url.length(43),
});

export type BackupFile = z.infer<typeof backupFileSchema>;
export type BackupBody = Omit<BackupFile, "mac">;
export type BackupItem = BackupFile["items"][number];
export type BackupAttachment = BackupFile["attachments"][number];

export type BackupSummary = {
  createdAt: string;
  itemCount: number;
  attachmentCount: number;
  attachmentBytes: number;
  collections: Partial<Record<VaultCollection, number>>;
};

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new BackupError("invalid_format");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
  }
  throw new BackupError("invalid_format");
}

export type ParsedBackup = {
  file: BackupFile;
  canonicalBody: string;
};

export function parseBackupText(text: string): ParsedBackup {
  if (typeof text !== "string" || text.length === 0) throw new BackupError("corrupted");
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError("corrupted");
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new BackupError("unsupported_format");
  const record = raw as Record<string, unknown>;
  if (record.format !== BACKUP_FORMAT) throw new BackupError("unsupported_format");
  if (typeof record.version === "number" && record.version > BACKUP_VERSION) {
    throw new BackupError("unsupported_version");
  }
  const result = backupFileSchema.safeParse(raw);
  if (!result.success) throw new BackupError("invalid_format");
  const body: Record<string, unknown> = { ...record };
  delete body.mac;
  return { file: result.data, canonicalBody: canonicalJson(body) };
}

export function summarizeBackup(file: BackupFile): BackupSummary {
  const collections: Partial<Record<VaultCollection, number>> = {};
  for (const item of file.items) collections[item.collection] = (collections[item.collection] ?? 0) + 1;
  return {
    createdAt: file.createdAt,
    itemCount: file.items.length,
    attachmentCount: file.attachments.length,
    attachmentBytes: file.attachments.reduce((sum, a) => sum + a.sizeBytes, 0),
    collections,
  };
}

export function readBackupSummary(text: string): BackupSummary {
  return summarizeBackup(parseBackupText(text).file);
}

export function backupFilename(date: Date = new Date()): string {
  return `vault-${date.toISOString().slice(0, 10)}${BACKUP_EXTENSION}`;
}
