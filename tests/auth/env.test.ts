import { describe, expect, it } from "vitest";
import { allowsFallbackEnv, authCookieOptions, FALLBACK_PUBLIC_ENV, parsePublicEnv, resolvePublicEnv } from "@/lib/supabase/env";

describe("parsePublicEnv", () => {
  it("parses and trims trailing slashes", () => {
    expect(
      parsePublicEnv({
        NEXT_PUBLIC_SUPABASE_URL: "https://ref.supabase.co/",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "anon",
        NEXT_PUBLIC_SITE_URL: "http://localhost:3000/",
      }),
    ).toEqual({ supabaseUrl: "https://ref.supabase.co", supabaseAnonKey: "anon", siteUrl: "http://localhost:3000" });
  });

  it("throws naming only the invalid keys, never values", () => {
    let message = "";
    try {
      parsePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: "javascript:secret-value", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "", NEXT_PUBLIC_SITE_URL: undefined });
    } catch (error) {
      message = String(error);
    }
    expect(message).toContain("NEXT_PUBLIC_SUPABASE_URL");
    expect(message).toContain("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
    expect(message).toContain("NEXT_PUBLIC_SITE_URL");
    expect(message).not.toContain("secret-value");
  });
});

describe("resolvePublicEnv", () => {
  const complete = {
    NEXT_PUBLIC_SUPABASE_URL: "https://ref.supabase.co",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "anon",
    NEXT_PUBLIC_SITE_URL: "https://vault.example",
  };

  it("uses real values when present", () => {
    expect(resolvePublicEnv(complete, false)).toEqual({
      env: { supabaseUrl: "https://ref.supabase.co", supabaseAnonKey: "anon", siteUrl: "https://vault.example" },
      missing: [],
    });
  });

  it("fails loudly at production runtime when config is missing", () => {
    expect(() => resolvePublicEnv({ ...complete, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "" }, false)).toThrow(
      /Missing public environment configuration: NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/,
    );
  });

  it("uses placeholders only for local runs and production builds", () => {
    const { env, missing } = resolvePublicEnv({}, true);
    expect(missing).toHaveLength(3);
    expect(env.supabaseUrl).toBe(FALLBACK_PUBLIC_ENV.NEXT_PUBLIC_SUPABASE_URL);
    expect(allowsFallbackEnv({ nodeEnv: "development" })).toBe(true);
    expect(allowsFallbackEnv({ nodeEnv: "test" })).toBe(true);
    expect(allowsFallbackEnv({ nodeEnv: "production", nextPhase: "phase-production-build" })).toBe(true);
    expect(allowsFallbackEnv({ nodeEnv: "production", nextPhase: "phase-production-server" })).toBe(false);
    expect(allowsFallbackEnv({ nodeEnv: "production" })).toBe(false);
  });

  it("still validates present values instead of replacing them", () => {
    expect(() => resolvePublicEnv({ ...complete, NEXT_PUBLIC_SUPABASE_URL: "javascript:x" }, true)).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });
});

describe("authCookieOptions", () => {
  it("marks auth cookies Secure on https and always SameSite=Lax", () => {
    const base = { supabaseUrl: "https://ref.supabase.co", supabaseAnonKey: "anon" };
    expect(authCookieOptions({ ...base, siteUrl: "https://vault.example" })).toEqual({ path: "/", sameSite: "lax", secure: true });
    expect(authCookieOptions({ ...base, siteUrl: "http://localhost:3000" }).secure).toBe(false);
  });
});
