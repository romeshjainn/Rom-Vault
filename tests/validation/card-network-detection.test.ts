import { describe, expect, it } from "vitest";
import { detectCardNetwork, matchingCardNetworks, maxCardDigits, validateCardNumber, luhnValid, type CardNetworkId } from "@/lib/validation/card";

// Verbatim copy of detectCardNetwork from git HEAD, before diners/discover/jcb/unionpay were added.
function legacyDetect(value: string): CardNetworkId | null {
  const digits = value.replace(/\D/g, "");
  if (/^3[47]/.test(digits)) return "amex";
  if (/^4/.test(digits)) return "visa";
  if (/^5[1-5]/.test(digits)) return "mastercard";
  if (/^2/.test(digits)) {
    if (digits.length < 4) return /^2[2-7]/.test(digits) ? "mastercard" : null;
    const prefix = Number(digits.slice(0, 4));
    return prefix >= 2221 && prefix <= 2720 ? "mastercard" : null;
  }
  if (/^(60|65|81|82|508)/.test(digits)) return "rupay";
  return null;
}

function withLuhn(partial: string) {
  for (let digit = 0; digit <= 9; digit++) if (luhnValid(`${partial}${digit}`)) return `${partial}${digit}`;
  throw new Error("unreachable");
}

function* prefixes(maxLength: number) {
  for (let length = 1; length <= maxLength; length++) {
    for (let n = 0; n < 10 ** length; n++) yield String(n).padStart(length, "0");
  }
}

describe("card network detection: backward compatibility", () => {
  it.each([
    ["60", "rupay"],
    ["65", "rupay"],
    ["81", "rupay"],
    ["82", "rupay"],
    ["508", "rupay"],
    ["6011", "rupay"],
    ["6521", "rupay"],
    ["8100", "rupay"],
    ["5081", "rupay"],
    ["4", "visa"],
    ["51", "mastercard"],
    ["2221", "mastercard"],
    ["34", "amex"],
    ["37", "amex"],
  ] as const)("%s still resolves to %s", (prefix, network) => {
    expect(detectCardNetwork(prefix)).toBe(network);
    expect(legacyDetect(prefix)).toBe(network);
  });

  it("keeps the network of every 1 to 6 digit prefix that had one before", () => {
    const changed: string[] = [];
    for (const prefix of prefixes(6)) {
      const before = legacyDetect(prefix);
      if (before !== null && detectCardNetwork(prefix) !== before) changed.push(prefix);
    }
    expect(changed).toEqual([]);
  });

  it("only gives a network to prefixes that had none when it is one of the four new ones", () => {
    const added = new Set<string>();
    for (const prefix of prefixes(6)) {
      if (legacyDetect(prefix) === null) {
        const now = detectCardNetwork(prefix);
        if (now) added.add(now);
      }
    }
    expect([...added].sort()).toEqual(["diners", "discover", "jcb", "unionpay"]);
  });
});

describe("card network detection: new networks", () => {
  it.each([
    ["30000000000004", "diners"],
    ["30500000000000", "diners"],
    ["30950000000000", "diners"],
    ["36000000000000", "diners"],
    ["38000000000000", "diners"],
    ["39000000000000", "diners"],
    ["6440000000000000", "discover"],
    ["6490000000000000", "discover"],
    ["3528000000000000", "jcb"],
    ["3589000000000000", "jcb"],
    ["3530000000000000", "jcb"],
    ["6200000000000000", "unionpay"],
    ["6221260000000000", "unionpay"],
    ["6299999999999999", "unionpay"],
  ] as const)("%s is %s", (number, network) => {
    expect(detectCardNetwork(number)).toBe(network);
  });

  it.each(["306", "3094", "3527", "359", "35", "643", "650", "3", "30"])("%s is not claimed by a new network", (prefix) => {
    const network = detectCardNetwork(prefix);
    expect(["diners", "discover", "jcb", "unionpay"]).not.toContain(network);
  });

  it("ignores spaces and dashes", () => {
    expect(detectCardNetwork("3528 0000 0000 0000")).toBe("jcb");
    expect(detectCardNetwork("6200-0000-0000-0000")).toBe("unionpay");
  });

  it("never lets two networks claim the same prefix", () => {
    const overlapping: string[] = [];
    for (const prefix of prefixes(6)) {
      if (matchingCardNetworks(prefix).length > 1) overlapping.push(prefix);
    }
    expect(overlapping).toEqual([]);
  });

  it("applies each network's length rules", () => {
    expect(maxCardDigits("diners")).toBe(19);
    expect(maxCardDigits("amex")).toBe(15);
    expect(validateCardNumber(withLuhn("3056930009020"), { required: true })).toBeNull();
    expect(validateCardNumber(withLuhn("620000000000000"), { required: true })).toBeNull();
    expect(validateCardNumber(withLuhn("62000000000"), { required: true })).toBe("UnionPay card numbers are 16, 17, 18 or 19 digits");
    expect(validateCardNumber(withLuhn("35280000000000"), { required: true })).toBe("JCB card numbers are 16, 17, 18 or 19 digits");
  });
});
