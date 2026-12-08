import { describe, expect, it } from "vitest";
import {
  cardExpiryField,
  cardNumberField,
  detectCardNetwork,
  formatCardExpiryInput,
  formatCardNumber,
  formatRegistration,
  isBharatSeries,
  luhnValid,
  maskCardNumber,
  maxCardDigits,
  normalizeCardExpiry,
  normalizeCardNumber,
  normalizeEngineNumber,
  normalizeRegistration,
  normalizeVin,
  parseOdometer,
  validateCardExpiry,
  validateCardNumber,
  validateChassisNumber,
  validateEngineNumber,
  validateOdometer,
  validateRegistration,
  validateVin,
} from "@/lib/validation";

function withLuhn(partial: string) {
  for (let digit = 0; digit <= 9; digit++) if (luhnValid(`${partial}${digit}`)) return `${partial}${digit}`;
  throw new Error("unreachable");
}

describe("vehicle registration", () => {
  it.each([
    ["MH12AB1234", "MH 12 AB 1234"],
    ["mh-12-ab-1234", "MH 12 AB 1234"],
    ["KA 05 MN 0042", "KA 05 MN 0042"],
    ["DL3CAB1234", "DL 3 CAB 1234"],
    ["TN09A7", "TN 09 A 7"],
    ["GJ011234", "GJ 01 1234"],
    ["22BH1234AA", "22 BH 1234 AA"],
    ["21 bh 0001 c", "21 BH 0001 C"],
  ])("accepts %s", (value, formatted) => {
    expect(validateRegistration(value, { currentYear: 2026 })).toBeNull();
    expect(formatRegistration(value)).toBe(formatted);
  });

  it("detects BH series", () => {
    expect(isBharatSeries("22 BH 1234 AA")).toBe(true);
    expect(isBharatSeries("MH 12 AB 1234")).toBe(false);
    expect(normalizeRegistration(" mh.12 ab-1234 ")).toBe("MH12AB1234");
  });

  it("gives specific errors", () => {
    expect(validateRegistration("ZZ12AB1234")).toBe("Registration numbers start with a state code, like MH or KA");
    expect(validateRegistration("MH12AB12345")).toBe("Enter a number like MH 12 AB 1234 or 22 BH 1234 AA");
    expect(validateRegistration("MH12ABCD1234")).toBe("Enter a number like MH 12 AB 1234 or 22 BH 1234 AA");
    expect(validateRegistration("MH12")).toBe("Enter the full number, like MH 12 AB 1234");
    expect(validateRegistration("MH12AB0000")).toBe("The last part of the number can't be 0000");
    expect(validateRegistration("20BH1234AA", { currentYear: 2026 })).toBe("BH series numbers start with the registration year, 21 or later");
    expect(validateRegistration("30BH1234AA", { currentYear: 2026 })).toBe("BH series numbers start with the registration year, 21 or later");
    expect(validateRegistration("22BH12AA")).toBe("BH series numbers look like 22 BH 1234 AA");
    expect(validateRegistration("MH12_AB")).toBe("Registration numbers have only letters and digits");
    expect(validateRegistration("", { required: true })).toBe("Enter the registration number");
  });
});

describe("VIN, chassis and engine numbers", () => {
  it("validates 17-character VINs without coercing", () => {
    expect(validateVin("MA3FJEB1S00123456")).toBeNull();
    expect(normalizeVin(" ma3fjeb1s0-0123456 ")).toBe("MA3FJEB1S00123456");
    expect(normalizeVin("00012345678901234")).toBe("00012345678901234");
    expect(validateVin("MA3FJEB1S0012345")).toBe("A VIN is 17 characters");
    expect(validateVin("MA3FJEB1SO0123456")).toBe("VINs never use the letters I, O or Q. Check for 1 or 0");
    expect(validateVin("MA3FJEB1S0012345*")).toBe("VINs have only letters and digits");
  });

  it("accepts older chassis numbers", () => {
    expect(validateChassisNumber("MA3FJEB1S00123456")).toBeNull();
    expect(validateChassisNumber("ABC12345")).toBeNull();
    expect(validateChassisNumber("MA3FJEB1SI0123456")).toMatch(/never use I, O or Q/);
    expect(validateChassisNumber("AB12")).toBe("Chassis numbers are usually 17 characters");
    expect(validateChassisNumber("AB12#45")).toBe("Chassis numbers have only letters and digits");
  });

  it("validates engine numbers", () => {
    expect(validateEngineNumber("K12MN1234567")).toBeNull();
    expect(validateEngineNumber("g4fg-ab123456")).toBeNull();
    expect(normalizeEngineNumber(" k12m n123 ")).toBe("K12MN123");
    expect(normalizeEngineNumber("0001234")).toBe("0001234");
    expect(validateEngineNumber("AB1")).toBe("Engine numbers are 5 to 25 characters");
    expect(validateEngineNumber("-AB123")).toBe("Engine numbers have only letters, digits and hyphens");
  });

  it("parses odometer readings", () => {
    expect(parseOdometer("42,500")).toBe(42500);
    expect(parseOdometer("42500 km")).toBe(42500);
    expect(parseOdometer("0")).toBe(0);
    expect(parseOdometer("12.5")).toBeUndefined();
    expect(parseOdometer("-5")).toBeUndefined();
    expect(parseOdometer("3000000")).toBeUndefined();
    expect(validateOdometer("42,500")).toBeNull();
    expect(validateOdometer("12.5")).toBe("Enter whole kilometres, like 42,500");
    expect(validateOdometer("3000000")).toBe("That reading looks too high");
  });
});

describe("card number", () => {
  it.each([
    ["4111111111111111", "visa"],
    ["4222222222222", "visa"],
    ["5555555555554444", "mastercard"],
    ["2223003122003222", "mastercard"],
    ["378282246310005", "amex"],
    ["371449635398431", "amex"],
  ] as const)("accepts %s as %s", (number, network) => {
    expect(validateCardNumber(number)).toBeNull();
    expect(detectCardNetwork(number)).toBe(network);
  });

  it("accepts RuPay numbers with a valid checksum", () => {
    const rupay = withLuhn("608001000000000");
    expect(detectCardNetwork(rupay)).toBe("rupay");
    expect(validateCardNumber(rupay)).toBeNull();
    expect(detectCardNetwork("508")).toBe("rupay");
    expect(detectCardNetwork("8201")).toBe("rupay");
  });

  it("detects networks while typing", () => {
    expect(detectCardNetwork("4")).toBe("visa");
    expect(detectCardNetwork("34")).toBe("amex");
    expect(detectCardNetwork("22")).toBe("mastercard");
    expect(detectCardNetwork("2220")).toBeNull();
    expect(detectCardNetwork("2721")).toBeNull();
    expect(detectCardNetwork("2720")).toBe("mastercard");
    expect(detectCardNetwork("21")).toBeNull();
    expect(detectCardNetwork("9")).toBeNull();
    expect(detectCardNetwork("")).toBeNull();
  });

  it("groups digits per network", () => {
    expect(formatCardNumber("4111111111111111")).toBe("4111 1111 1111 1111");
    expect(formatCardNumber("4111-1111-1111-1111-111")).toBe("4111 1111 1111 1111 111");
    expect(formatCardNumber("378282246310005")).toBe("3782 822463 10005");
    expect(formatCardNumber("3782822463100059999")).toBe("3782 822463 10005");
    expect(formatCardNumber("55555555555544449")).toBe("5555 5555 5555 4444");
    expect(formatCardNumber("37828")).toBe("3782 8");
    expect(maxCardDigits(null)).toBe(19);
    expect(normalizeCardNumber("4111 1111")).toBe("41111111");
    expect(maskCardNumber("4111 1111 1111 1111")).toBe("•••• 1111");
  });

  it("gives specific errors", () => {
    expect(validateCardNumber("4111111111111112")).toBe("That card number isn't valid. Check for a typo");
    expect(validateCardNumber("411111111111111")).toBe("Visa card numbers are 13, 16 or 19 digits");
    expect(validateCardNumber("37828224631000")).toBe("American Express card numbers are 15 digits");
    expect(validateCardNumber("555555555555444")).toBe("Mastercard card numbers are 16 digits");
    expect(validateCardNumber("9111 1111")).toBe("Card numbers are 12 to 19 digits");
    expect(validateCardNumber("4111 1111 abcd")).toBe("Card numbers contain digits only");
    expect(validateCardNumber("", { required: true })).toBe("Enter the card number");
    expect(cardNumberField.input).toMatchObject({ inputMode: "numeric", autoComplete: "cc-number" });
  });
});

describe("card expiry", () => {
  const today = "2026-11-28";

  it("formats typed expiry", () => {
    expect(formatCardExpiryInput("0")).toBe("0");
    expect(formatCardExpiryInput("1")).toBe("1");
    expect(formatCardExpiryInput("4")).toBe("04");
    expect(formatCardExpiryInput("082")).toBe("08/2");
    expect(formatCardExpiryInput("08/29")).toBe("08/29");
    expect(formatCardExpiryInput("082930")).toBe("08/29");
  });

  it("normalizes loose expiry", () => {
    expect(normalizeCardExpiry("8/29")).toBe("08/29");
    expect(normalizeCardExpiry("0829")).toBe("08/29");
    expect(normalizeCardExpiry("08/2029")).toBe("08/29");
    expect(normalizeCardExpiry("08-29")).toBe("08/29");
    expect(normalizeCardExpiry("13/29")).toBeNull();
    expect(normalizeCardExpiry("829")).toBeNull();
    expect(normalizeCardExpiry("aa/bb")).toBeNull();
  });

  it("validates month, past and future bounds", () => {
    expect(validateCardExpiry("11/26", { today })).toBeNull();
    expect(validateCardExpiry("12/30", { today })).toBeNull();
    expect(validateCardExpiry("10/26", { today })).toBe("This card has expired");
    expect(validateCardExpiry("13/29", { today })).toBe("Month must be between 01 and 12");
    expect(validateCardExpiry("00/29", { today })).toBe("Month must be between 01 and 12");
    expect(validateCardExpiry("11/46", { today })).toBeNull();
    expect(validateCardExpiry("12/46", { today })).toBe("That expiry is too far in the future");
    expect(validateCardExpiry("8/29", { today })).toBe("Use MM/YY, like 08/29");
    expect(validateCardExpiry("", { required: true })).toBe("Enter the expiry date");
    expect(cardExpiryField.input.autoComplete).toBe("cc-exp");
  });

});
