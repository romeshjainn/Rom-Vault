"use server";

import { z } from "zod";
import { getVaultOwner } from "@/lib/auth/owner";
import { loginKdf, loginVerifier } from "@/lib/auth/schemas";
import { getLiveUser, recordSecurityEvent } from "@/lib/auth/server-session";
import { isEnvelope } from "@/lib/crypto/aead";
import type { Envelope } from "@/lib/crypto/types";
import { answersShare, isBirthdate, lockStatus, macOf, seal } from "@/lib/recovery/gate";
import { ANSWER_COUNT, PROOF_RE } from "@/lib/recovery/remote-crypto";
import { getRecoveryPepper, getRecoveryTimeZone, loadRecovery } from "@/lib/recovery/store";
import { createLogger } from "@/lib/security/logger";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { verifyPassword } from "./_lib/verify-password";

const log = createLogger("settings.recovery");

export type RemoteRecoveryStatus =
  | { status: "unavailable" }
  | { status: "not-configured"; available: boolean }
  | { status: "configured"; available: true; prompts: string[]; updatedAt: string; lock: "open" | "locked"; howTo: string };

export type RemoteRecoveryResult = { status: "ok" } | { status: "error"; message: string };

const FAILED: RemoteRecoveryResult = { status: "error", message: "Couldn't save remote recovery. Try again in a moment." };

async function signedInOwner(): Promise<{ userId: string; loginEmail: string } | null> {
  const { live } = await getLiveUser(await createClient());
  if (!live) return null;
  const owner = await getVaultOwner();
  return owner.userId && owner.userId === live.user.id ? { userId: owner.userId, loginEmail: owner.loginEmail } : null;
}

async function ownerId(): Promise<string | null> {
  return (await signedInOwner())?.userId ?? null;
}

function howTo(birthdate: string): string {
  const zone = getRecoveryTimeZone();
  return `On the sign-in page, type your birthdate followed by the current time (${zone}, 24-hour) into the password box and press Sign in, for example ${birthdate}1435 at 2:35 pm. Wrong attempts look like a wrong password.`;
}

export async function getRemoteRecoveryStatus(): Promise<RemoteRecoveryStatus> {
  try {
    const userId = await ownerId();
    if (!userId) return { status: "unavailable" };
    const pepper = getRecoveryPepper();
    if (!pepper) return { status: "not-configured", available: false };
    const record = await loadRecovery(pepper, userId);
    if (!record) return { status: "not-configured", available: true };
    return {
      status: "configured",
      available: true,
      prompts: record.settings.prompts,
      updatedAt: record.updatedAt,
      lock: lockStatus(record, Date.now()),
      howTo: howTo(record.settings.birthdate),
    };
  } catch (error) {
    log.error("status unavailable", { error });
    return { status: "unavailable" };
  }
}

export async function prepareRemoteRecovery(salt: string): Promise<{ share: string } | null> {
  try {
    const pepper = getRecoveryPepper();
    if (!pepper || typeof salt !== "string" || !/^[A-Za-z0-9_-]{16,128}$/.test(salt) || !(await ownerId())) return null;
    return { share: answersShare(pepper, salt) };
  } catch (error) {
    log.error("prepare failed", { error });
    return null;
  }
}

const saveSchema = z.object({
  birthdate: z.string().refine(isBirthdate),
  prompts: z.array(z.string().trim().min(3).max(120)).length(ANSWER_COUNT),
  answersKdf: loginKdf,
  answersVerifier: z.string().regex(PROOF_RE),
  answersWrapped: z.custom<Envelope>(isEnvelope),
  vaultProof: z.string().regex(PROOF_RE),
  loginSecret: loginVerifier,
});

export type SaveRemoteRecoveryInput = {
  birthdate: string;
  prompts: string[];
  answersKdf: string;
  answersVerifier: string;
  answersWrapped: Envelope;
  vaultProof: string;
  loginSecret: string;
};

export async function saveRemoteRecovery(input: SaveRemoteRecoveryInput): Promise<RemoteRecoveryResult> {
  try {
    const parsed = saveSchema.safeParse(input);
    if (!parsed.success) return { status: "error", message: "Check the date and questions, then try again." };
    if (new Set(parsed.data.prompts.map((prompt) => prompt.toLowerCase())).size !== ANSWER_COUNT) {
      return { status: "error", message: "Use three different questions." };
    }
    const pepper = getRecoveryPepper();
    const owner = await signedInOwner();
    if (!pepper || !owner) return FAILED;
    const check = await verifyPassword(owner.loginEmail, parsed.data.loginSecret);
    if (check === "wrong") return { status: "error", message: "That master password is incorrect." };
    if (check !== "ok") return FAILED;
    const { userId } = owner;
    const { error } = await createAdminClient()
      .from("vault_recovery")
      .upsert({
        user_id: userId,
        sealed: seal(pepper, { birthdate: parsed.data.birthdate, prompts: parsed.data.prompts }),
        answers_kdf: parsed.data.answersKdf,
        answers_mac: macOf(pepper, "answers", parsed.data.answersVerifier),
        answers_wrapped: parsed.data.answersWrapped,
        proof_mac: macOf(pepper, "proof", parsed.data.vaultProof),
        failures: 0,
        lockouts: 0,
        locked_until: null,
        updated_at: new Date().toISOString(),
      });
    if (error) {
      log.error("save failed", { code: error.code ?? "unknown" });
      return FAILED;
    }
    await recordSecurityEvent({ userId, kind: "remote_recovery_set" });
    return { status: "ok" };
  } catch (error) {
    log.error("save failed", { error });
    return FAILED;
  }
}

export async function removeRemoteRecovery(): Promise<RemoteRecoveryResult> {
  try {
    const userId = await ownerId();
    if (!userId) return FAILED;
    const { error } = await createAdminClient().from("vault_recovery").delete().eq("user_id", userId);
    if (error) return FAILED;
    await recordSecurityEvent({ userId, kind: "remote_recovery_removed" });
    return { status: "ok" };
  } catch {
    return FAILED;
  }
}
