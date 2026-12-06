"use server";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPublicEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { createLogger } from "@/lib/security/logger";
import { LOGIN_KDF_KEY } from "@/lib/auth/owner";
import { classifyPasswordError } from "@/lib/auth/messages";
import { clearLocalSession, getLiveUser, recordSecurityEvent } from "@/lib/auth/server-session";
import { createSupabaseAccountAdmin } from "./_lib/account-admin";
import {
  runChangeAccountPassword,
  runDeleteAccount,
  runVerifyErase,
  type AccountDeps,
  type PasswordCheck,
} from "./_lib/account-actions";
import type { SettingsActionState } from "./_lib/account-schemas";

const log = createLogger("settings");

async function verifyPassword(email: string, password: string): Promise<PasswordCheck> {
  const { supabaseUrl, supabaseAnonKey } = getPublicEnv();
  const probe = createSupabaseClient<Database>(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  try {
    const { data, error } = await probe.auth.signInWithPassword({ email, password });
    if (error) {
      const outcome = classifyPasswordError(error);
      if (outcome !== "wrong") log.error("Password check failed", { code: error.code ?? "unknown", status: error.status ?? 0 });
      return outcome === "misconfigured" ? "unavailable" : outcome;
    }
    if (data.session) await probe.auth.signOut({ scope: "local" }).catch(() => undefined);
    return "ok";
  } catch {
    return "unavailable";
  }
}

async function deps(): Promise<AccountDeps> {
  const supabase = await createClient();
  let admin: ReturnType<typeof createSupabaseAccountAdmin> | null = null;

  return {
    async currentUser() {
      const { check, live } = await getLiveUser(supabase);
      if (check === "unavailable") throw new Error("Session could not be checked.");
      if (!live?.user.email) return null;
      return { id: live.user.id, email: live.user.email, sessionId: live.sessionId };
    },
    verifyPassword,
    admin() {
      admin ??= createSupabaseAccountAdmin(createAdminClient());
      return admin;
    },
    async updatePassword(userId, password, kdf) {
      const { error } = await createAdminClient().auth.admin.updateUserById(userId, { password, app_metadata: { [LOGIN_KDF_KEY]: kdf } });
      if (!error) return "ok";
      if (error.code === "weak_password" || error.status === 422) return "weak";
      log.warn("Account password update failed", { code: error.code ?? "unknown" });
      return "unavailable";
    },
    async signInAgain(email, password) {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) log.warn("Sign-in after password update failed", { code: error.code ?? "unknown" });
      return !error;
    },
    async recordEvent(kind, user) {
      await recordSecurityEvent({ userId: user.id, kind, sessionId: user.sessionId });
    },
    async signOutLocal() {
      await clearLocalSession(supabase);
    },
  };
}

export async function changeAccountPassword(_prev: SettingsActionState, formData: FormData): Promise<SettingsActionState> {
  return runChangeAccountPassword(await deps(), formData);
}

export async function verifyErasePassword(_prev: SettingsActionState, formData: FormData): Promise<SettingsActionState> {
  return runVerifyErase(await deps(), formData);
}

export async function deleteAccount(_prev: SettingsActionState, formData: FormData): Promise<SettingsActionState> {
  const result = await runDeleteAccount(await deps(), formData);
  if (result.status === "error" && !result.fieldErrors) log.warn("Account deletion did not complete");
  return result;
}
