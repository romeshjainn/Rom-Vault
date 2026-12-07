import { describe, expect, it } from "vitest";
import type { Vehicle } from "@/lib/types";
import { rtoCodeFromPlate, vehiclePapers } from "@/lib/vehicles";

const car = {
  id: "v1",
  nickname: "Blue hatchback",
  registrationNumber: "KA01AB1234",
  documents: [
    { id: "p1", kind: "rc", title: "RC scan", file: { id: "f1", name: "rc.pdf", kind: "pdf", sizeKb: 10 }, addedOn: "2026-01-01" },
    { id: "p2", kind: "insurance", title: "Policy 2026", file: { id: "f2", name: "p.pdf", kind: "pdf", sizeKb: 10 }, addedOn: "2026-01-01" },
  ],
} as Vehicle;

const ids = (query: string) => vehiclePapers([car], query).map((item) => item.paper.id);

describe("vehiclePapers", () => {
  it("lists every paper without a query", () => {
    expect(ids("")).toEqual(["p1", "p2"]);
  });

  it("matches the title, kind, vehicle name and number plate", () => {
    expect(ids("rc scan")).toEqual(["p1"]);
    expect(ids("insurance")).toEqual(["p2"]);
    expect(ids("hatchback")).toEqual(["p1", "p2"]);
    expect(ids("ka01ab")).toEqual(["p1", "p2"]);
    expect(ids("passport")).toEqual([]);
  });
});

describe("rtoCodeFromPlate", () => {
  it("reads the state and RTO code from a number plate", () => {
    expect(rtoCodeFromPlate("MH 04 AB 1234")).toBe("MH-04");
    expect(rtoCodeFromPlate("dl1cab1234")).toBe("DL-01");
  });

  it("returns nothing for a Bharat series plate", () => {
    expect(rtoCodeFromPlate("22 BH 1234 AA")).toBeUndefined();
  });
});
