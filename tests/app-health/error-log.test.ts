import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { ERROR_LOG_CAP, buildEntry, saveEntry, clearErrors, listErrors, recordError, resetErrorLogConnection, logError } from "@/lib/diagnostics/error-log";
import { redactMessage, trimStack } from "@/lib/diagnostics/redact";

describe("redaction", () => {
  it("removes secrets, numbers, emails, amounts and query strings", () => {
    const out = redactMessage(
      "password=hunter2 token: abc123 key=xyz card 4111 1111 1111 1111 phone +91 98765 43210 a/c 123456789012 mail me@example.com paid ₹12,500.50 and Rs. 300 url https://x.test/p?id=9&t=secret#k=abcDEF Bearer abc.def.ghi"
    );
    for (const leaked of ["hunter2", "abc123", "xyz", "4111", "98765", "123456789012", "me@example.com", "12,500", "Rs. 300", "id=9", "secret", "abcDEF", "abc.def.ghi"]) expect(out).not.toContain(leaked);
    expect(out).toContain("https://x.test/p?[redacted]");
  });

  it.each([
    ['password: "correct horse battery staple"', /horse|battery/],
    [`Unexpected token 'h', "hunter2pass" is not valid JSON`, /hunter2/],
    ["PIN 4821 rejected, CVV 123 wrong, otp is 567890", /4821|123|567890/],
    ["Balance 452310.75 is too low", /452310/],
    ["PAN ABCDE1234F, passport K1234567, IFSC HDFC0001234, car KA05MN4321, upi asha@okicici", /ABCDE|K1234|HDFC0|KA05|asha/],
    ['{"accountNumber":"1234567"}', /1234567/],
    ["Aadhaar Asha Rao.pdf isn't uploaded yet.", /Asha/],
    ["Failed at /passwords?id=abc&q=hdfc", /abc|hdfc/],
  ])("removes personal details from: %s", (message, leaked) => {
    expect(redactMessage(message)).not.toMatch(leaked);
    expect(buildEntry("t", new Error(message)).stack ?? "").not.toMatch(leaked);
  });

  it("keeps what is needed to find a bug", () => {
    expect(redactMessage("Cannot read properties of undefined (reading 'amount')")).toContain("'amount'");
    expect(redactMessage("Request failed with status 500")).toContain("500");
    expect(redactMessage("PGRST116")).toBe("PGRST116");
    expect(trimStack("Error: x\n    at save (https://a.test/chunk.js:1204:33)")).toContain("chunk.js:1204:33");
  });

  it("keeps ordinary text and trims stacks", () => {
    expect(redactMessage("Failed to fetch")).toBe("Failed to fetch");
    const stack = trimStack(["Error: x", ...Array.from({ length: 30 }, (_, i) => `    at f${i} (https://a.test/c.js?v=1:${i}:2)`)].join("\n"))!;
    expect(stack.split("\n").length).toBeLessThanOrEqual(9);
    expect(stack).not.toContain("v=1");
  });

  it("stores redacted data only", () => {
    const entry = buildEntry("sync", new Error("bad for me@example.com password=pw1"));
    expect(JSON.stringify(entry)).not.toMatch(/me@example|pw1/);
  });
});

describe("error log store", () => {
  beforeEach(async () => {
    await clearErrors();
  });

  it("dedupes repeats with a count and lists newest first", async () => {
    const same = new Error("same");
    await recordError("sync", same);
    await recordError("sync", same);
    await recordError("sms", new Error("other"));
    const list = await listErrors();
    expect(list).toHaveLength(2);
    expect(list.find((e) => e.message === "same")?.count).toBe(2);
    expect(list[0].at >= list[1].at).toBe(true);
  });

  it("caps at 500, dropping the oldest", async () => {
    for (let i = 0; i < ERROR_LOG_CAP + 5; i++) await saveEntry(buildEntry("t", new Error(`failure number ${"n".repeat(i % 9)} item ${String.fromCharCode(97 + (i % 26), 97 + Math.floor(i / 26))} end`), new Date(Date.UTC(2026, 0, 1) + i * 1000)));
    const list = await listErrors();
    expect(list.length).toBe(ERROR_LOG_CAP);
  }, 60_000);

  it("never throws and clears", async () => {
    expect(() => logError("x", undefined)).not.toThrow();
    expect(() => logError("x", { weird: Symbol("s") })).not.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 100));
    resetErrorLogConnection();
    expect(await clearErrors()).toBe(true);
    expect(await listErrors()).toEqual([]);
  });
});
