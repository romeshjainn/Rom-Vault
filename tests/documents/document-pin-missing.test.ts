import { describe, expect, it } from "vitest";
import type { VaultDocument } from "@/lib/types";
import {
  MAX_PINNED_DOCUMENTS,
  canPinDocument,
  describeMissing,
  missingPartChip,
  missingParts,
  pinnedCount,
  pinnedFirst,
  sortDocuments,
} from "@/lib/document-types";

const doc = (extra: Partial<VaultDocument> = {}): VaultDocument => ({
  id: "d1",
  type: "aadhaar",
  title: "Aadhaar",
  holder: "Asha",
  number: "2341 2341 2346",
  issuer: "",
  values: {},
  customFields: [],
  files: [{ id: "f", name: "a.pdf", kind: "pdf", sizeKb: 1 }],
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...extra,
});

describe("missing fields per type", () => {
  it("flags required spec fields but not optional ones", () => {
    expect(missingParts(doc())).toEqual(["field:dob", "field:gender"]);
    expect(missingParts(doc({ values: { dob: "1990-01-01", gender: "Female" } }))).toEqual([]);
    expect(missingParts(doc({ type: "medical", number: "", values: {} }))).toEqual([]);
  });

  it("names fields without opening the document", () => {
    expect(missingPartChip("aadhaar", "field:dob")).toBe("No DOB");
    expect(missingPartChip("passport", "expiry")).toBe("No expiry");
    expect(missingPartChip("passport", "file")).toBe("No file");
    expect(describeMissing(["field:dob", "file"], "aadhaar")).toBe("Missing date of birth and file");
  });
});

describe("pinning", () => {
  const many = (count: number) => Array.from({ length: count }, (_, i) => doc({ id: `d${i}`, title: `Doc ${i}`, pinnedAt: i < count ? "2026-01-01" : undefined }));

  it("allows at most five pins but always allows unpinning", () => {
    const five = many(MAX_PINNED_DOCUMENTS);
    expect(pinnedCount(five)).toBe(5);
    expect(canPinDocument(five, doc({ id: "x" }))).toBe(false);
    expect(canPinDocument(five, five[0])).toBe(true);
    expect(canPinDocument(five.slice(1), doc({ id: "x" }))).toBe(true);
  });

  it("keeps pinned documents on top whatever the sort", () => {
    const docs = [
      doc({ id: "a", title: "Alpha" }),
      doc({ id: "z", title: "Zed", pinnedAt: "2026-01-01" }),
      doc({ id: "m", title: "Mid", expiresOn: "2026-02-01" }),
    ];
    for (const sort of ["name", "recent", "expiry", "urgency"] as const) {
      expect(pinnedFirst(sortDocuments(docs, sort))[0].id).toBe("z");
    }
    expect(pinnedFirst(sortDocuments(docs, "name")).map((item) => item.id)).toEqual(["z", "a", "m"]);
  });
});
