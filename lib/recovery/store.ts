import "server-only";
import { z } from "zod";
import { isEnvelope } from "@/lib/crypto/aead";
import { assertKdfParams } from "@/lib/crypto/kdf";
import type { Envelope, KdfParams } from "@/lib/crypto/types";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_TIME_ZONE, type LockState, unseal } from "./gate";

export const RECOVERY_TICKET_COOKIE = "vault_continue";

export type SealedSettings = { birthdate: string; prompts: string[] };

export type RecoveryRecord = LockState & {
  userId: string;
  settings: SealedSettings;
  answersKdf: KdfParams;
  answersMac: string;
  answersWrapped: Envelope;
  proofMac: string;
  updatedAt: string;
};

const sealedSchema = z.object({ birthdate: z.string(), prompts: z.array(z.string()) });

export function getRecoveryPepper(): string | null {
  const value = process.env.RECOVERY_PEPPER;
  return typeof value === "string" && value.length >= 32 && !value.startsWith("replace-with-") ? value : null;
}

export function getRecoveryTimeZone(): string {
  const zone = process.env.RECOVERY_TIME_ZONE || DEFAULT_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: zone });
    return zone;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

export async function loadRecovery(pepper: string, userId: string): Promise<RecoveryRecord | null> {
  const { data, error } = await createAdminClient().from("vault_recovery").select("*").eq("user_id", userId).maybeSingle();
  if (error) throw new Error("Recovery settings could not be read.", { cause: error });
  if (!data) return null;
  const settings = sealedSchema.parse(unseal(pepper, data.sealed));
  assertKdfParams(data.answers_kdf);
  if (!isEnvelope(data.answers_wrapped)) throw new Error("Recovery settings are malformed.");
  return {
    userId: data.user_id,
    settings,
    answersKdf: data.answers_kdf,
    answersMac: data.answers_mac,
    answersWrapped: data.answers_wrapped,
    proofMac: data.proof_mac,
    failures: data.failures,
    lockouts: data.lockouts,
    lockedUntil: data.locked_until,
    updatedAt: data.updated_at,
  };
}

export async function saveLockState(userId: string, state: LockState): Promise<void> {
  const { error } = await createAdminClient()
    .from("vault_recovery")
    .update({ failures: state.failures, lockouts: state.lockouts, locked_until: state.lockedUntil })
    .eq("user_id", userId);
  if (error) throw new Error("Recovery attempts could not be saved.", { cause: error });
}

export async function loadRecoveryEnvelope(userId: string): Promise<Envelope | null> {
  const { data, error } = await createAdminClient().from("vault_keyring").select("wrapped_key_recovery").eq("user_id", userId).maybeSingle();
  if (error) throw new Error("Keyring could not be read.", { cause: error });
  const value: unknown = data?.wrapped_key_recovery ?? null;
  return isEnvelope(value) ? value : null;
}
