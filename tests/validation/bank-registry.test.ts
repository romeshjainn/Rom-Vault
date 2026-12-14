import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bankFace, bankFromIfsc, bankIds, banks, ifscMismatch } from "@/lib/banks";

const css = readFileSync("app/globals.css", "utf8");
const light = css.slice(css.indexOf(":root {"), css.indexOf("\n.dark {"));
const dark = css.slice(css.indexOf("\n.dark {"));

describe("bank registry", () => {
  it("covers the 15 named banks plus other", () => {
    expect(bankIds).toEqual(
      expect.arrayContaining(["hdfc", "sbi", "icici", "axis", "kotak", "au", "yes", "indusind", "idfc", "pnb", "bob", "canara", "union", "federal", "idbi", "other"])
    );
    expect(bankIds).toHaveLength(16);
  });

  it("gives every bank a distinct IFSC bank code that resolves back to it", () => {
    const codes = new Map<string, string>();
    for (const id of bankIds) {
      const { ifscPrefix } = banks[id];
      if (id === "other") {
        expect(ifscPrefix).toBe("");
        continue;
      }
      expect(ifscPrefix).toMatch(/^[A-Z]{4}0$/);
      expect(codes.has(ifscPrefix.slice(0, 4)), `${id} reuses a code`).toBe(false);
      codes.set(ifscPrefix.slice(0, 4), id);
      expect(bankFromIfsc(`${ifscPrefix}001234`)).toBe(id);
      expect(ifscMismatch(id, `${ifscPrefix}001234`)).toBe(false);
    }
  });

  it("still leaves unknown IFSC codes unmatched", () => {
    expect(bankFromIfsc("ZZZZ0001234")).toBeUndefined();
    expect(bankFromIfsc("BARB0VJABCD")).toBe("bob");
  });

  it.each(bankIds)("defines the %s tint tokens in light and dark", (id) => {
    for (const [name, block] of [["light", light], ["dark", dark]] as const) {
      expect(block, `${id} bank token (${name})`).toMatch(new RegExp(`--bank-${id}: oklch\\(`));
      expect(block, `${id} face token (${name})`).toMatch(new RegExp(`--face-${id}: oklch\\(`));
    }
    expect(css).toContain(`--color-bank-${id}: var(--bank-${id})`);
    expect(css).toContain(`--color-face-${id}: var(--face-${id})`);
    expect(banks[id].face).toBe(`bg-face-${id}`);
    expect(banks[id].bar).toBe(`bg-bank-${id}`);
    expect(banks[id].accent).toBe(`bg-bank-${id}/10 text-bank-${id}`);
    expect(bankFace(id)).toBe(`bg-face-${id}`);
    expect(banks[id].monogram.length).toBeGreaterThan(0);
  });
});
