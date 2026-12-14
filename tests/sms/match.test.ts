import { describe, expect, it } from "vitest";
import { matchTarget } from "@/lib/sms/match";
import { issuerOfSender } from "@/lib/sms/senders";
import { account, creditCard, debitCard } from "../relations/fixtures";

const owners = (extra: Partial<Parameters<typeof matchTarget>[1]> = {}) => ({ bankAccounts: [account("a1")], creditCards: [creditCard("c1")], debitCards: [], ...extra });

describe("matchTarget", () => {
  it("matches an account by bank and ending", () => {
    expect(matchTarget({ issuer: "hdfc", kind: "account", tail: "5678" }, owners())).toEqual({ type: "bank", id: "a1" });
    expect(matchTarget({ issuer: "icici", kind: "account", tail: "5678" }, owners())).toBeNull();
    expect(matchTarget({ issuer: "hdfc", kind: "account", tail: "78" }, owners())).toBeNull();
  });

  it("skips ambiguous endings", () => {
    const bankAccounts = [account("a1"), account("a2", { accountNumber: "60200012345678" })];
    expect(matchTarget({ issuer: "hdfc", kind: "account", tail: "5678" }, owners({ bankAccounts }))).toBeNull();
    expect(matchTarget({ issuer: "hdfc", kind: "card", tail: "0004" }, owners({ debitCards: [debitCard("d1", "a1", { number: "4000000000000004" })] }))).toBeNull();
  });

  it("matches cards, resolving debit cards to their account", () => {
    const debitCards = [debitCard("d1", "a1")];
    expect(matchTarget({ issuer: "hdfc", kind: "card", tail: "0004" }, owners({ debitCards }))).toEqual({ type: "card", id: "c1" });
    expect(matchTarget({ issuer: "hdfc", kind: "card", tail: "1111" }, owners({ debitCards }))).toEqual({ type: "bank", id: "a1" });
    expect(matchTarget({ issuer: "hdfc", kind: "credit-card", tail: "1111" }, owners({ debitCards }))).toBeNull();
  });

  it("matches other banks by name", () => {
    const bankAccounts = [account("a1", { bank: "other", bankName: "Canara Bank" })];
    expect(matchTarget({ issuer: "canara", kind: "account", tail: "5678" }, owners({ bankAccounts }))).toEqual({ type: "bank", id: "a1" });
    expect(matchTarget({ issuer: "pnb", kind: "account", tail: "5678" }, owners({ bankAccounts }))).toBeNull();
  });
});

describe("1: banks with their own id", () => {
  it.each([
    ["pnb", "AD-PNBSMS", "Punjab National Bank"],
    ["bob", "AD-BOBSMS", "Bank of Baroda"],
    ["canara", "AD-CANBNK", "Canara Bank"],
    ["union", "AD-UNIONB", "Union Bank of India"],
    ["idfc", "AD-IDFCFB", "IDFC FIRST Bank"],
    ["yes", "AD-YESBNK", "YES Bank"],
    ["indusind", "AD-INDUSB", "IndusInd Bank"],
    ["federal", "AD-FEDBNK", "Federal Bank"],
    ["au", "AD-AUBANK", "AU Small Finance Bank"],
    ["idbi", "AD-IDBIBK", "IDBI Bank"],
  ] as const)("matches %s by its id and by the older other + name", (bank, sender, bankName) => {
    const issuer = issuerOfSender(sender)!.id;
    const match = (owner: object) => matchTarget({ issuer, kind: "account", tail: "5678" }, { bankAccounts: [account("a1", owner)], creditCards: [], debitCards: [] });
    expect(match({ bank, bankName })).toEqual({ type: "bank", id: "a1" });
    expect(match({ bank: "other", bankName })).toEqual({ type: "bank", id: "a1" });
    expect(match({ bank: "hdfc", bankName })).toBeNull();
    expect(match({ bank: "other", bankName: "Some Cooperative" })).toBeNull();
  });
});
