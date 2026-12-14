import { describe, expect, it } from "vitest";
import { addRecord, fingerprintOf } from "@/lib/sms/dedupe";
import { HOUR, MINUTE, NOW, record, sms } from "./fixtures";

const spend = { direction: "debit", amount: 100 } as const;

describe("fingerprintOf", () => {
  it("is stable for the same message and differs by time", async () => {
    const first = await fingerprintOf(sms("VM-HDFCBK", "Rs.1  debited"));
    expect(await fingerprintOf(sms("AD-HDFCBK", "Rs.1 debited"))).toBe(first);
    expect(await fingerprintOf(sms("VM-HDFCBK", "Rs.1 debited", NOW + 1))).not.toBe(first);
    expect(first).not.toContain("debited");
  });
});

describe("addRecord", () => {
  it("merges the same reference and keeps the stated balance", () => {
    const records = addRecord([record({ ...spend, reference: "R1" })], record({ ...spend, reference: "R1", at: NOW + HOUR, balance: 900 }));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ balance: 900, at: NOW + HOUR });
  });

  it("merges a repeat within minutes when a reference is missing", () => {
    expect(addRecord([record({ ...spend, reference: "R1" })], record({ ...spend, at: NOW + MINUTE }))).toHaveLength(1);
  });

  it("merges a repeated balance-only alert but keeps a different or later balance", () => {
    const base = [record({ balance: 900 })];
    expect(addRecord(base, record({ balance: 900, at: NOW + MINUTE }))).toBe(base);
    expect(addRecord(base, record({ balance: 800, at: NOW + MINUTE }))).toHaveLength(2);
    expect(addRecord(base, record({ balance: 900, at: NOW + HOUR }))).toHaveLength(2);
    expect(addRecord(base, record({ balance: 900, target: { type: "bank", id: "a2" } }))).toHaveLength(2);
  });

  it("joins a balance-only alert with the transaction that states the same balance", () => {
    expect(addRecord([record({ balance: 900 })], record({ ...spend, balance: 900, at: NOW + MINUTE }))).toMatchObject([{ ...spend, balance: 900 }]);
    expect(addRecord([record({ ...spend, balance: 900 })], record({ balance: 900, at: NOW + MINUTE }))).toHaveLength(1);
  });

  it("keeps distinct transactions", () => {
    const base = [record({ ...spend, reference: "R1" })];
    expect(addRecord(base, record({ ...spend, reference: "R2" }))).toHaveLength(2);
    expect(addRecord(base, record({ ...spend, at: NOW + HOUR }))).toHaveLength(2);
    expect(addRecord(base, record({ ...spend, direction: "credit", reference: "R1" }))).toHaveLength(2);
    expect(addRecord([record({ ...spend, available: 500 })], record({ ...spend, available: 400, at: NOW + MINUTE }))).toHaveLength(2);
  });
});
