import { describe, expect, it } from "vitest";
import { hostOf, matchesQuery, normalizeUrl, platformKey, recoveryContactIdsOf, safeHref, validateCredentialFields } from "@/lib/credentials";
import { generateVaultKey } from "@/lib/crypto/keys";
import { contactUsage } from "@/lib/selectors";
import { createVaultStore } from "@/lib/vault-store-core";
import { createFakeEngine, createFakeServices, encryptedRow, USER_ID } from "../store/fake-engine";
import {
  contactMatchesValue,
  findContactByValue,
  formatContactValue,
  normalizeContact,
  validateContact,
  suggestedContactLabel,
  validateContactLabel,
} from "@/components/contacts/contact-kinds";
import { contact, credential } from "../relations/fixtures";

const base = { name: "Netflix", url: "", username: "", password: "secret", notes: "", customFields: [] };

describe("credential urls", () => {
  it("normalizes bare domains and rejects unsafe schemes", () => {
    expect(normalizeUrl("netflix.com")).toBe("https://netflix.com");
    expect(normalizeUrl("  https://www.hdfcbank.com/login ")).toBe("https://www.hdfcbank.com/login");
    expect(normalizeUrl("")).toBe("");
    expect(normalizeUrl("javascript:alert(1)")).toBe("");
    expect(normalizeUrl("data:text/html,hi")).toBe("");
  });

  it("only produces an href for http(s) links", () => {
    expect(safeHref("https://javascript:alert(1)")).toBeNull();
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("java\tscript:alert(1)")).toBeNull();
    expect(safeHref("https://user:pw@example.com")).toBeNull();
    expect(safeHref(undefined)).toBeNull();
    expect(safeHref("example.com")).toBe("https://example.com");
  });

  it("extracts hosts without query strings or fragments", () => {
    expect(hostOf("https://www.amazon.in/ap/signin?x=1")).toBe("amazon.in");
    expect(hostOf("example.com#top")).toBe("example.com");
    expect(platformKey({ url: "https://netbanking.hdfcbank.co.in/x", name: "HDFC" })).toBe("hdfcbank.co.in");
  });
});

describe("validateCredentialFields", () => {
  it("requires a name and password and reports them in field order", () => {
    const { errors } = validateCredentialFields({ ...base, name: " ", password: "" });
    expect(Object.keys(errors)).toEqual(["name", "password"]);
    expect(errors.name).toMatch(/name/);
  });

  it("validates url, lengths and custom fields", () => {
    const { errors, customFieldIndex } = validateCredentialFields({
      ...base,
      url: "javascript:alert(1)",
      username: "u".repeat(257),
      notes: "n".repeat(20_001),
      customFields: [
        { id: "1", label: "PIN hint", value: "birthday" },
        { id: "2", label: "", value: "orphan value" },
      ],
    });
    expect(errors.url).toMatch(/http/);
    expect(errors.username).toMatch(/256/);
    expect(errors.notes).toMatch(/20,000/);
    expect(errors.customFields).toBe("Custom field 2: Add a label for this field");
    expect(customFieldIndex).toBe(1);
  });

  it("accepts a minimal valid login", () => {
    expect(validateCredentialFields(base).errors).toEqual({});
  });
});

describe("matchesQuery", () => {
  it("searches name, username, url and custom fields", () => {
    const c = credential("a", { name: "Netflix", username: "me@x.in", customFields: [{ id: "f", label: "Profile", value: "Kids" }] });
    expect(matchesQuery(c, "netf")).toBe(true);
    expect(matchesQuery(c, "me@x")).toBe(true);
    expect(matchesQuery(c, "kids")).toBe(true);
    expect(matchesQuery(c, "zzz")).toBe(false);
  });
});

describe("contact kinds", () => {
  it("validates emails and phones with clear messages", () => {
    expect(validateContact("email", "")).toBe("Enter an email address");
    expect(validateContact("email", "name@")).toMatch(/valid email/);
    expect(validateContact("email", "Name@Example.com")).toBeUndefined();
    expect(validateContact("phone", "")).toBe("Enter a mobile number");
    expect(validateContact("phone", "12345")).toMatch(/10-digit/);
    expect(validateContact("phone", "5876543210")).toMatch(/start with 6, 7, 8 or 9/);
    expect(validateContact("phone", "+91 98765 43210")).toBeUndefined();
    expect(validateContact("phone", "+44 20 7946 0958")).toBeUndefined();
    expect(validateContactLabel(" ")).toBeUndefined();
    expect(validateContactLabel("x".repeat(41))).toMatch(/40/);
  });

  it("suggests a label when none is typed", () => {
    expect(suggestedContactLabel("email", "Asha@Gmail.com")).toBe("Personal");
    expect(suggestedContactLabel("email", "asha@acme.co.in")).toBe("Acme");
    expect(suggestedContactLabel("email", "")).toBe("Personal");
    expect(suggestedContactLabel("phone", "98765 43210")).toBe("Mobile");
  });

  it("formats values for storage and keeps leading zeros meaningful", () => {
    expect(formatContactValue("email", " Me@Example.COM ")).toBe("me@example.com");
    expect(formatContactValue("phone", "09876543210")).toBe("+91 98765 43210");
    expect(formatContactValue("phone", "9876543210")).toBe("+91 98765 43210");
  });

  it("treats different spellings of one number or email as the same contact", () => {
    expect(normalizeContact("phone", "98765 43210")).toBe(normalizeContact("phone", "+91-98765-43210"));
    expect(normalizeContact("phone", "9876543210")).toBe("+919876543210");
    const phone = contact("p", { kind: "phone", value: "9876543210" });
    expect(contactMatchesValue(phone, "+91 98765 43210")).toBe(true);
    expect(contactMatchesValue(phone, "98765")).toBe(false);
    const email = contact("e", { value: "me@example.com" });
    expect(contactMatchesValue(email, " ME@example.com")).toBe(true);
    expect(contactMatchesValue(email, "")).toBe(false);
    expect(findContactByValue([email, phone], "098765 43210")?.id).toBe("p");
  });
});

describe("recovery and two-factor contacts", () => {
  it("merges the legacy recovery contact with the list without duplicates", () => {
    expect(recoveryContactIdsOf(credential("pw1"))).toEqual([]);
    expect(recoveryContactIdsOf(credential("pw1", { recoveryContactId: "a" }))).toEqual(["a"]);
    expect(recoveryContactIdsOf(credential("pw1", { recoveryContactId: "a", recoveryContactIds: ["b", "a"] }))).toEqual(["b", "a"]);
  });

  it("lists and clears two-factor and recovery contacts when a contact is removed", async () => {
    const key = await generateVaultKey();
    const rows = [
      await encryptedRow(key, "contacts", contact("ct1")),
      await encryptedRow(key, "contacts", contact("ct2", { value: "other@example.com" })),
      await encryptedRow(key, "credentials", credential("pw1", { name: "Bank", twoFactor: true, twoFactorMethod: "contact", twoFactorContactId: "ct1" })),
      await encryptedRow(key, "credentials", credential("pw2", { name: "Shop", recoveryContactIds: ["ct1", "ct2"] })),
    ];
    const store = createVaultStore({ userId: USER_ID, vaultKey: key, engine: createFakeEngine(rows), services: createFakeServices(), finalizeDelayMs: 0 });
    try {
      await store.hydrate();
      const state = store.getSnapshot().state;
      expect(contactUsage(state, contact("ct1")).map((use) => use.label).sort()).toEqual(["Bank two-factor codes", "Shop recovery"]);

      store.remove("contacts", "ct1");
      const after = store.getSnapshot().state.credentials;
      const bank = after.find((item) => item.id === "pw1")!;
      const shop = after.find((item) => item.id === "pw2")!;
      expect(bank.twoFactorContactId).toBeUndefined();
      expect(bank.twoFactor).toBe(true);
      expect(shop.recoveryContactIds).toEqual(["ct2"]);
    } finally {
      await store.dispose();
    }
  });
});
