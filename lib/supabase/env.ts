import { z } from "zod";

const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  NEXT_PUBLIC_SITE_URL: z.url({ protocol: /^https?$/ }),
});

export type PublicEnv = {
  supabaseUrl: string;
  supabaseAnonKey: string;
  siteUrl: string;
};

type PublicEnvKey = keyof z.infer<typeof publicEnvSchema>;

export type PublicEnvSource = Partial<Record<PublicEnvKey, string | undefined>>;

export function parsePublicEnv(source: Record<string, string | undefined>): PublicEnv {
  const result = publicEnvSchema.safeParse(source);
  if (!result.success) {
    const keys = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))].join(", ");
    throw new Error(`Invalid public environment configuration: ${keys}`);
  }
  return {
    supabaseUrl: result.data.NEXT_PUBLIC_SUPABASE_URL.replace(/\/+$/, ""),
    supabaseAnonKey: result.data.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    siteUrl: result.data.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, ""),
  };
}

export const FALLBACK_PUBLIC_ENV: Record<PublicEnvKey, string> = {
  NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "missing-publishable-key",
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
};

export function allowsFallbackEnv(runtime: { nodeEnv?: string; nextPhase?: string }): boolean {
  return runtime.nodeEnv !== "production" || runtime.nextPhase === "phase-production-build";
}

export function resolvePublicEnv(source: PublicEnvSource, allowFallback: boolean): { env: PublicEnv; missing: PublicEnvKey[] } {
  const keys = Object.keys(FALLBACK_PUBLIC_ENV) as PublicEnvKey[];
  const missing = keys.filter((key) => !source[key]);
  if (missing.length > 0 && !allowFallback) {
    throw new Error(
      `Missing public environment configuration: ${missing.join(", ")}. Set these variables for this deployment; Vault can't connect to Supabase without them.`,
    );
  }
  const merged: Record<string, string | undefined> = {};
  for (const key of keys) merged[key] = source[key] || FALLBACK_PUBLIC_ENV[key];
  return { env: parsePublicEnv(merged), missing };
}

let warned = false;

export function getPublicEnv(): PublicEnv {
  const { env, missing } = resolvePublicEnv(
    {
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    },
    allowsFallbackEnv({ nodeEnv: process.env.NODE_ENV, nextPhase: process.env.NEXT_PHASE }),
  );
  if (missing.length > 0 && !warned && process.env.NODE_ENV !== "test") {
    warned = true;
    console.warn(`[vault] Using local placeholder values for ${missing.join(", ")}. Sign-in won't work until they are set.`);
  }
  return env;
}

export function authCookieOptions(env: PublicEnv = getPublicEnv()) {
  return { path: "/", sameSite: "lax" as const, secure: env.siteUrl.startsWith("https://") };
}
