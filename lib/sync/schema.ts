import { z } from "zod";
import { SYNC_ERROR_CODES } from "@/lib/sync/errors";

export const VAULT_COLLECTIONS = [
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
] as const;

export const MAX_ENVELOPE_CT_CHARS = 2 * 1024 * 1024;

const base64Url = /^[A-Za-z0-9_-]+$/;

export const collectionSchema = z.enum(VAULT_COLLECTIONS);

export const itemIdSchema = z.string().min(1).max(64);

export const timestampSchema = z
  .string()
  .min(1)
  .max(64)
  .refine((value) => !Number.isNaN(Date.parse(value)));

export const envelopeSchema = z.strictObject({
  v: z.literal(1),
  iv: z.string().length(16).regex(base64Url),
  ct: z.string().min(22).max(MAX_ENVELOPE_CT_CHARS).regex(base64Url),
});

export const remoteRowSchema = z
  .object({
    id: itemIdSchema,
    collection: collectionSchema,
    envelope: envelopeSchema.nullable(),
    revision: z.int().min(1),
    deleted: z.boolean(),
    key_version: z.int().min(1),
    client_updated_at: timestampSchema.nullable(),
    updated_at: timestampSchema,
    seq: z.int().min(1),
  })
  .refine((row) => row.deleted || row.envelope !== null);

export const localChangeSchema = z
  .object({
    id: itemIdSchema,
    collection: collectionSchema,
    envelope: envelopeSchema.nullable(),
    deleted: z.boolean().optional(),
    clientUpdatedAt: timestampSchema.optional(),
    touch: z.boolean().optional(),
    attachmentIds: z.array(itemIdSchema).optional(),
  })
  .refine((change) => change.deleted === true || change.envelope !== null);

export const outboxEntrySchema = z
  .object({
    id: itemIdSchema,
    collection: collectionSchema,
    envelope: envelopeSchema.nullable(),
    deleted: z.boolean(),
    clientUpdatedAt: timestampSchema,
    baseRevision: z.int().min(0),
    order: z.number().finite(),
    version: z.int().min(1),
    failedCode: z.enum(SYNC_ERROR_CODES).optional(),
    touch: z.boolean().optional(),
    attachmentIds: z.array(itemIdSchema).optional(),
  })
  .refine((entry) => entry.deleted || entry.envelope !== null);

export const upsertResultSchema = z.object({
  status: z.enum(["ok", "conflict"]),
  revision: z.int().min(0),
  seq: z.int().min(1).nullable(),
  server_envelope: envelopeSchema.nullable(),
  server_deleted: z.boolean().nullable(),
  server_client_updated_at: timestampSchema.nullable(),
});

export const syncMetaSchema = z.object({
  cursor: z.int().min(0),
  ready: z.boolean(),
  stagingCursor: z.int().min(0),
  repairIds: z.array(itemIdSchema).max(100_000),
  lastSyncAt: timestampSchema.nullable(),
});

export const attachmentRecordSchema = z.object({
  id: z.string().min(1).max(64),
  data: z.instanceof(Uint8Array),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  size: z.int().min(0),
  cachedAt: timestampSchema,
});

export const cachedKeyringSchema = z.object({
  kdf: z.object({
    alg: z.literal("argon2id"),
    v: z.literal(19),
    memoryKiB: z.int().min(1),
    iterations: z.int().min(1),
    parallelism: z.int().min(1),
    salt: z.string().min(1).max(128).regex(base64Url),
  }),
  wrapped_key: envelopeSchema,
  wrapped_key_recovery: envelopeSchema.nullable(),
  key_version: z.int().min(1),
  updated_at: timestampSchema,
});
