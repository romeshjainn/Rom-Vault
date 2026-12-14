import { describe, expect, it } from "vitest";
import type { VaultDocument } from "@/lib/types";
import {
  allDocumentTags,
  describeMissing,
  documentExpiryStatus,
  documentNumberRule,
  documentTypeLabel,
  documentTypes,
  getDocumentType,
  matchesDocumentQuery,
  missingParts,
  reminderLabel,
  reminderWindow,
  sortDocuments,
  validateDocumentField,
} from "@/lib/document-types";

const TODAY = "2026-11-29";

const doc = (extra: Partial<VaultDocument> = {}): VaultDocument => ({
  id: "d1",
  type: "passport",
  title: "Passport",
  holder: "Asha Rao",
  number: "K1234567",
  issuer: "Mumbai",
  values: {},
  customFields: [],
  files: [{ id: "f1", name: "scan.pdf", kind: "pdf", sizeKb: 120 }],
  updatedAt: "2026-11-01T10:00:00.000Z",
  ...extra,
});

describe("document number rules", () => {
  it("validates identity numbers per type", () => {
    expect(documentNumberRule("pan").validate("ABCPE1234F")).toBeNull();
    expect(documentNumberRule("pan").validate("ABCDE1234")).toMatch(/10 characters/);
    expect(documentNumberRule("aadhaar").validate("2341 2341 2346")).toBeNull();
    expect(documentNumberRule("aadhaar").validate("1234 5678 9012")).not.toBeNull();
    expect(documentNumberRule("passport").validate("k1234567")).toBeNull();
    expect(documentNumberRule("voter-id").validate("ABC123")).toMatch(/3 letters/);
    expect(documentNumberRule("driving-license").validate("MH14 20110062821")).toBeNull();
  });

  it("normalizes without numeric coercion and keeps leading zeros", () => {
    expect(documentNumberRule("certificate").normalize("  00123 ")).toBe("00123");
    expect(documentNumberRule("marksheet").validate("0001")).toBeNull();
    expect(documentNumberRule("pan").normalize("abcpe 1234f")).toBe("ABCPE1234F");
    expect(documentNumberRule("aadhaar").normalize("234123412346")).toBe("2341 2341 2346");
    expect(documentNumberRule("driving-license").normalize("mh14-20110062821")).toBe("MH14 20110062821");
    expect(documentNumberRule("pan").format("abc")).toBe("ABC");
  });

  it("gives identity types input attributes from lib/validation and limits generic numbers", () => {
    expect(documentNumberRule("aadhaar").input.inputMode).toBe("numeric");
    expect(documentNumberRule("pan").input.autoCapitalize).toBe("characters");
    expect(documentNumberRule("custom").input.maxLength).toBe(40);
    expect(documentNumberRule("custom").validate("x".repeat(41))).toMatch(/40 characters/);
  });

  it("requires numbers only for identity documents", () => {
    const required = documentTypes.filter((type) => type.numberRequired).map((type) => type.id);
    expect(required).toEqual(["aadhaar", "pan", "passport", "driving-license", "voter-id"]);
  });
});

describe("type-specific fields", () => {
  const field = (key: string) => getDocumentType("aadhaar").fields.find((item) => item.key === key)!;

  it("validates dates of birth, phones, years and selects", () => {
    expect(validateDocumentField(field("dob"), "2030-01-01", TODAY)).toMatch(/future/i);
    expect(validateDocumentField(field("dob"), "1990-05-04", TODAY)).toBeNull();
    expect(validateDocumentField(field("mobile"), "12345", TODAY)).not.toBeNull();
    expect(validateDocumentField(field("mobile"), "+91 98765 43210", TODAY)).toBeNull();
    expect(validateDocumentField(field("gender"), "Unknown", TODAY)).toMatch(/options/);
    const year = getDocumentType("certificate").fields.find((item) => item.key === "year")!;
    expect(validateDocumentField(year, "16", TODAY)).toMatch(/4-digit/);
    expect(validateDocumentField(year, "2031", TODAY)).toMatch(/between 1900 and 2026/);
    expect(validateDocumentField(year, "2016", TODAY)).toBeNull();
    const part = getDocumentType("voter-id").fields.find((item) => item.key === "part")!;
    expect(validateDocumentField(part, "14a", TODAY)).toMatch(/digits/);
    expect(validateDocumentField(part, "", TODAY)).toBeNull();
  });
});

describe("expiry and reminders", () => {
  it("uses the default 60 day window and the document's own reminder", () => {
    expect(documentExpiryStatus(doc({ expiresOn: "2026-12-11" }), TODAY)).toMatchObject({ tone: "soon", label: "Expires in 12 days" });
    expect(documentExpiryStatus(doc({ expiresOn: "2026-12-11", reminderDays: 7 }), TODAY)?.tone).toBe("valid");
    expect(documentExpiryStatus(doc({ expiresOn: "2027-04-01", reminderDays: 180 }), TODAY)?.tone).toBe("upcoming");
    expect(documentExpiryStatus(doc({ expiresOn: TODAY }), TODAY)?.label).toBe("Expires today");
    expect(documentExpiryStatus(doc({ expiresOn: "2026-11-26" }), TODAY)).toMatchObject({ tone: "expired", label: "Expired 3 days ago" });
    expect(documentExpiryStatus(doc({ expiresOn: undefined }), TODAY)).toBeNull();
  });

  it("ignores invalid stored reminder values", () => {
    expect(reminderWindow({ reminderDays: -4 })).toBe(60);
    expect(reminderWindow({ reminderDays: 1.5 })).toBe(60);
    expect(reminderWindow({ reminderDays: 15 })).toBe(15);
    expect(reminderLabel({ expiresOn: "2027-01-01", reminderDays: 15 })).toBe("15 days before expiry");
    expect(reminderLabel({ expiresOn: undefined })).toBeUndefined();
  });
});

describe("completeness", () => {
  it("lists missing number, expiry and file for the type", () => {
    const full = { nationality: "Indian", dob: "1990-01-01" };
    expect(missingParts(doc({ expiresOn: "2030-01-01", values: full }))).toEqual([]);
    expect(missingParts(doc({ number: "", files: [], values: full }))).toEqual(["number", "expiry", "file"]);
    expect(missingParts(doc({ type: "certificate", number: "", files: [], values: { course: "B.Tech", year: "2016" } }))).toEqual(["file"]);
    expect(missingParts(doc({ type: "custom", number: "", expiresOn: undefined }))).toEqual([]);
    expect(describeMissing(["number", "expiry", "file"])).toBe("Missing number, expiry date and file");
    expect(describeMissing(["file"])).toBe("Missing file");
    expect(describeMissing([])).toBe("");
  });
});

describe("labels, search, tags and sorting", () => {
  it("shows the custom type label only for custom documents", () => {
    expect(documentTypeLabel({ type: "custom", customTypeLabel: " Insurance policy " })).toBe("Insurance policy");
    expect(documentTypeLabel({ type: "custom", customTypeLabel: "" })).toBe("Other");
    expect(documentTypeLabel({ type: "pan", customTypeLabel: "Ignored" })).toBe("PAN");
  });

  it("searches title, holder, number, tags, custom labels and fields", () => {
    const target = doc({
      type: "custom",
      customTypeLabel: "Insurance policy",
      title: "Star Health",
      number: "POL-0042 991",
      tags: ["family", "health"],
      customFields: [{ id: "c1", label: "Agent", value: "Ravi" }],
    });
    expect(matchesDocumentQuery(target, "star")).toBe(true);
    expect(matchesDocumentQuery(target, "asha rao")).toBe(true);
    expect(matchesDocumentQuery(target, "0042991")).toBe(true);
    expect(matchesDocumentQuery(target, "insurance")).toBe(true);
    expect(matchesDocumentQuery(target, "#fam")).toBe(true);
    expect(matchesDocumentQuery(target, "#travel")).toBe(false);
    expect(matchesDocumentQuery(target, "ravi")).toBe(true);
    expect(matchesDocumentQuery(target, "health star")).toBe(true);
    expect(matchesDocumentQuery(target, "passport")).toBe(false);
    expect(matchesDocumentQuery(target, "  ")).toBe(true);
  });

  it("collects tags by frequency and tolerates malformed stored tags", () => {
    const docs = [doc({ tags: ["travel", "family"] }), doc({ tags: ["family"] }), doc({ tags: "oops" as unknown as string[] })];
    expect(allDocumentTags(docs)).toEqual(["family", "travel"]);
  });

  it("sorts by recent, name and expiry with undated last", () => {
    const docs = [
      doc({ id: "a", title: "b passport", updatedAt: "2026-10-01T00:00:00Z", expiresOn: "2028-01-01" }),
      doc({ id: "b", title: "A pan", updatedAt: "2026-11-20T00:00:00Z" }),
      doc({ id: "c", title: "Driving 10", updatedAt: "2026-09-01T00:00:00Z", expiresOn: "2027-01-01" }),
      doc({ id: "d", title: "Driving 9", updatedAt: "2026-08-01T00:00:00Z" }),
    ];
    expect(sortDocuments(docs, "recent").map((item) => item.id)).toEqual(["b", "a", "c", "d"]);
    expect(sortDocuments(docs, "name").map((item) => item.id)).toEqual(["b", "a", "d", "c"]);
    expect(sortDocuments(docs, "expiry").map((item) => item.id)).toEqual(["c", "a", "b", "d"]);
    expect(docs.map((item) => item.id)).toEqual(["a", "b", "c", "d"]);
  });
});
