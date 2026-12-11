"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import { LOGIN_KDF_KEY, getVaultOwner } from "@/lib/auth/owner";
import { loginKdf, loginVerifier } from "@/lib/auth/schemas";
import { recordSecurityEvent } from "@/lib/auth/server-session";
import { isEnvelope } from "@/lib/crypto/aead";
import type { Envelope } from "@/lib/crypto/types";
import { afterFailure, answersShare, lockStatus, macMatches, MAX_FAILURES, ticketValid } from "@/lib/recovery/gate";
import { PROOF_RE } from "@/lib/recovery/remote-crypto";
import { getRecoveryPepper, loadRecovery, RECOVERY_TICKET_COOKIE, saveLockState, type RecoveryRecord } from "@/lib/recovery/store";
import { createLogger } from "@/lib/security/logger";
import { createAdminClient } from "@/lib/supabase/admin";

const log = createLogger("auth.recovery");
const DAY_SECONDS = 86_400;

export type AnswersResult =
  | { status: "ok"; wrapped: Envelope; share: string }
  | { status: "wrong"; remaining: number }
  | { status: "locked"; until: string | null }
  | { status: "expired" }
  | { status: "unavailable" };

export type CompleteResult = { status: "ok" } | { status: "wrong" } | { status: "expired" } | { status: "unavailable" };

type Context = { pepper: string; record: RecoveryRecord };

async function context(): Promise<Context | null> {
  const pepper = getRecoveryPepper();
  if (!pepper || !ticketValid(pepper, (await cookies()).get(RECOVERY_TICKET_COOKIE)?.value, Date.now())) return null;
  const owner = await getVaultOwner();
  if (!owner.userId) return null;
  const record = await loadRecovery(pepper, owner.userId);
  return record ? { pepper, record } : null;
}

async function withinLimit(key: string, max: number, windowSeconds: number): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("check_rate_limit", { p_key: key, p_max: max, p_window_seconds: windowSeconds });
  if (error) throw new Error("Rate limit check failed.", { cause: error });
  return data === true;
}

export async function verifyRecoveryAnswers(verifier: string): Promise<AnswersResult> {
  try {
    if (typeof verifier !== "string" || !PROOF_RE.test(verifier)) return { status: "unavailable" };
    const ctx = await context();
    if (!ctx) return { status: "expired" };
    const { pepper, record } = ctx;
    const now = Date.now();
    if (lockStatus(record, now) === "locked") return { status: "locked", until: record.lockedUntil };
    if (!(await withinLimit(`recovery-answers:${record.userId}`, MAX_FAILURES, DAY_SECONDS))) return { status: "locked", until: null };

    if (macMatches(pepper, "answers", verifier, record.answersMac)) {
      if (record.failures > 0) await saveLockState(record.userId, { ...record, failures: 0 });
      return { status: "ok", wrapped: record.answersWrapped, share: answersShare(pepper, record.answersKdf.salt) };
    }

    const next = afterFailure(record, now);
    await saveLockState(record.userId, next);
    if (lockStatus(next, now) === "open") return { status: "wrong", remaining: MAX_FAILURES - next.failures };
    await recordSecurityEvent({ userId: record.userId, kind: "remote_recovery_locked" });
    return { status: "locked", until: next.lockedUntil };
  } catch (error) {
    log.error("answer check failed", { error });
    return { status: "unavailable" };
  }
}

const completeSchema = z.object({
  proof: z.string().regex(PROOF_RE),
  kdf: loginKdf,
  wrappedKey: z.custom<Envelope>(isEnvelope),
  loginVerifier,
  loginKdf,
});

export type CompleteInput = { proof: string; kdf: string; wrappedKey: Envelope; loginVerifier: string; loginKdf: string };

export async function completeRecovery(input: CompleteInput): Promise<CompleteResult> {
  try {
    const parsed = completeSchema.safeParse(input);
    if (!parsed.success) return { status: "unavailable" };
    const ctx = await context();
    if (!ctx) return { status: "expired" };
    const { pepper, record } = ctx;
    if (!(await withinLimit(`recovery-complete:${record.userId}`, 10, 3_600))) return { status: "unavailable" };
    if (!macMatches(pepper, "proof", parsed.data.proof, record.proofMac)) return { status: "wrong" };

    const admin = createAdminClient();
    const keyring = await admin
      .from("vault_keyring")
      .update({ kdf: parsed.data.kdf, wrapped_key: parsed.data.wrappedKey })
      .eq("user_id", record.userId);
    if (keyring.error) {
      log.error("recovery keyring update failed", { code: keyring.error.code ?? "unknown" });
      return { status: "unavailable" };
    }
    const auth = await admin.auth.admin.updateUserById(record.userId, {
      password: parsed.data.loginVerifier,
      app_metadata: { [LOGIN_KDF_KEY]: parsed.data.loginKdf },
    });
    if (auth.error) {
      log.error("recovery password update failed", { code: auth.error.code ?? "unknown" });
      return { status: "unavailable" };
    }

    await saveLockState(record.userId, { failures: 0, lockouts: 0, lockedUntil: null });
    (await cookies()).delete({ name: RECOVERY_TICKET_COOKIE, path: "/login" });
    await recordSecurityEvent({ userId: record.userId, kind: "remote_recovery_used" });
    return { status: "ok" };
  } catch (error) {
    log.error("recovery could not be completed", { error });
    return { status: "unavailable" };
  }
}
