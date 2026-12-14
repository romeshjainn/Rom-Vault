import { z } from "zod";
import {
  SHARE_EXPIRY_CLOCK_SKEW_MS,
  SHARE_MAX_EXPIRY_MS,
  SHARE_MAX_VIEWS,
  SHARE_MIN_EXPIRY_MS,
  SHARE_PASSWORD_MAX_LENGTH,
  SHARE_PASSWORD_MIN_LENGTH,
  SHARE_TOKEN_LENGTH,
} from "./constants";

const tokenSchema = z
  .string()
  .length(SHARE_TOKEN_LENGTH)
  .regex(/^[A-Za-z0-9_-]+$/);

export const sharePasswordSchema = z
  .string()
  .min(SHARE_PASSWORD_MIN_LENGTH)
  .max(SHARE_PASSWORD_MAX_LENGTH)
  .refine((value) => value.trim().length > 0);

export const createShareRequestSchema = z.strictObject({
  id: z.uuid(),
  token: tokenSchema,
  expiresAt: z.iso.datetime({ offset: true }),
  allowDownload: z.boolean(),
  maxViews: z.number().int().min(1).max(SHARE_MAX_VIEWS).nullable(),
  password: sharePasswordSchema.nullable(),
});

export const shareAccessRequestSchema = z.strictObject({
  token: z.string().max(256),
  password: z.string().max(SHARE_PASSWORD_MAX_LENGTH).optional(),
  intent: z.enum(["view", "download"]).default("view"),
});

export const shareIdSchema = z.uuid();

export type ShareExpiryCheck = { ok: true; expiresAt: Date } | { ok: false; reason: "too_soon" | "too_late" | "invalid" };

export function checkShareExpiry(expiresAt: string, now: Date = new Date()): ShareExpiryCheck {
  const ms = Date.parse(expiresAt);
  if (!Number.isFinite(ms)) return { ok: false, reason: "invalid" };
  const delta = ms - now.getTime();
  if (delta < SHARE_MIN_EXPIRY_MS - SHARE_EXPIRY_CLOCK_SKEW_MS) return { ok: false, reason: "too_soon" };
  if (delta > SHARE_MAX_EXPIRY_MS) return { ok: false, reason: "too_late" };
  return { ok: true, expiresAt: new Date(ms) };
}

const envelopeSchema = z.object({ v: z.literal(1), iv: z.string().max(64), ct: z.string() });

export const shareAccessResponseSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ok"),
    expiresAt: z.string(),
    allowDownload: z.boolean(),
    bundle: envelopeSchema,
    files: z.array(z.object({ id: z.string(), url: z.url() })),
  }),
  z.object({ status: z.literal("downloaded") }),
  z.object({
    status: z.enum([
      "password_required",
      "wrong_password",
      "expired",
      "revoked",
      "exhausted",
      "not_found",
      "rate_limited",
      "download_not_allowed",
      "invalid_request",
      "unavailable",
    ]),
    retryAfter: z.number().optional(),
  }),
]);

export type ShareAccessResponse = z.infer<typeof shareAccessResponseSchema>;
