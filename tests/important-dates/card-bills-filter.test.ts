import { describe, expect, it } from "vitest";
import type { CardBill } from "@/lib/card-bills";
import { cardBillsInFilter } from "@/lib/important-dates";
import { creditCard } from "../relations/fixtures";

const bill = (key: string, daysLeft: number | undefined, nickname: string): CardBill => ({
  key,
  card: creditCard(key, undefined, { nickname }),
  tone: "upcoming",
  label: "",
  daysLeft,
});

const bills = [bill("late", -2, "Travel"), bill("near", 5, "Fuel"), bill("far", 30, "Shopping"), bill("undated", undefined, "Spare")];
const keys = (list: CardBill[]) => list.map((item) => item.key);

describe("cardBillsInFilter", () => {
  it("follows the selected filter", () => {
    expect(keys(cardBillsInFilter(bills, "all", ""))).toEqual(["late", "near", "far", "undated"]);
    expect(keys(cardBillsInFilter(bills, "bills", ""))).toEqual(["late", "near", "far", "undated"]);
    expect(keys(cardBillsInFilter(bills, "overdue", ""))).toEqual(["late"]);
    expect(keys(cardBillsInFilter(bills, "soon", ""))).toEqual(["near"]);
    expect(cardBillsInFilter(bills, "birthdays", "")).toEqual([]);
  });

  it("searches by card name", () => {
    expect(keys(cardBillsInFilter(bills, "all", " fuel "))).toEqual(["near"]);
  });
});
