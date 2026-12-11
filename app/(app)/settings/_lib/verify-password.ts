import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { classifyPasswordError } from "@/lib/auth/messages";
import { createLogger } from "@/lib/security/logger";
import type { Database } from "@/lib/supabase/database.types";
import { getPublicEnv } from "@/lib/supabase/env";
import type { PasswordCheck } from "./account-actions";

const log = createLogger("settings");

export async function verifyPassword(email: string, password: string): Promise<PasswordCheck> {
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
