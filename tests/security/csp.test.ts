import { describe, expect, it } from "vitest";
import { buildCsp, cspDirectives, supabaseOrigins } from "@/lib/security/csp";

describe("supabaseOrigins", () => {
  it("derives https + wss origins from the project URL", () => {
    expect(supabaseOrigins("https://abc.supabase.co/some/path")).toEqual([
      "https://abc.supabase.co",
      "wss://abc.supabase.co",
    ]);
  });

  it("supports local http Supabase with ws", () => {
    expect(supabaseOrigins("http://127.0.0.1:54321")).toEqual(["http://127.0.0.1:54321", "ws://127.0.0.1:54321"]);
  });

  it("ignores missing, malformed or non-http URLs", () => {
    expect(supabaseOrigins(undefined)).toEqual([]);
    expect(supabaseOrigins("not a url")).toEqual([]);
    expect(supabaseOrigins("javascript:alert(1)")).toEqual([]);
  });

  it("cannot inject extra directives through the env value", () => {
    const csp = buildCsp({ supabaseUrl: "https://x.supabase.co; script-src *" });
    expect(csp).not.toContain("script-src *");
    expect(csp).not.toContain(";;");
  });
});

describe("buildCsp", () => {
  const prod = buildCsp({ supabaseUrl: "https://abc.supabase.co" });

  it("locks down framing, objects, base and forms", () => {
    expect(prod).toContain("frame-ancestors 'none'");
    expect(prod).toContain("object-src 'none'");
    expect(prod).toContain("base-uri 'none'");
    expect(prod).toContain("form-action 'self'");
    expect(prod).toContain("default-src 'self'");
    expect(prod).toContain("upgrade-insecure-requests");
  });

  it("allows Supabase only in connect-src", () => {
    expect(prod).toContain("connect-src 'self' https://abc.supabase.co wss://abc.supabase.co");
    const others = Object.entries(cspDirectives({ supabaseUrl: "https://abc.supabase.co" })).filter(
      ([name]) => name !== "connect-src",
    );
    for (const [, values] of others) expect(values.join(" ")).not.toContain("supabase");
  });

  it("allows WebAssembly for Argon2 but never eval in production", () => {
    expect(prod).toContain("'wasm-unsafe-eval'");
    expect(prod).not.toMatch(/'unsafe-eval'/);
    expect(buildCsp({ isDev: true })).toMatch(/'unsafe-eval'/);
    expect(buildCsp({ isDev: true })).not.toContain("upgrade-insecure-requests");
  });

  it("never allows wildcard or remote script sources", () => {
    const script = cspDirectives({ supabaseUrl: "https://abc.supabase.co" })["script-src"];
    expect(script.some((s) => s.includes("*") || s.startsWith("http"))).toBe(false);
  });

  it("blocks inline event-handler attributes in every mode", () => {
    expect(prod).toContain("script-src-attr 'none'");
    expect(buildCsp({ isDev: true })).toContain("script-src-attr 'none'");
  });

  it("allows no frames or media URLs, since the app embeds neither", () => {
    expect(prod).toContain("frame-src 'none'");
    expect(prod).toContain("media-src 'none'");
  });

  it("serialises as a single header line", () => {
    expect(prod).not.toMatch(/[\r\n]/);
    expect(prod.split("; ").length).toBe(Object.keys(cspDirectives({})).length);
  });
});
