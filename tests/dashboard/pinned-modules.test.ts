import { describe, expect, it } from "vitest";
import { MAX_PINNED_MODULES, orderedModules, resolvePinnedModules } from "@/lib/pinned-modules";

const hrefs = (items: { href: string }[]) => items.map((item) => item.href);

describe("resolvePinnedModules", () => {
  it("returns every module in the default order when nothing is pinned", () => {
    expect(resolvePinnedModules(undefined)).toEqual({ pinned: [], rest: orderedModules });
    expect(hrefs(orderedModules).slice(0, 3)).toEqual(["/passwords", "/documents", "/bank-accounts"]);
  });

  it("keeps pin order, ignores unknown hrefs and duplicates", () => {
    const { pinned, rest } = resolvePinnedModules(["/money", "/nope", "/settings", "/money", "/passwords"]);
    expect(hrefs(pinned)).toEqual(["/money", "/passwords"]);
    expect(hrefs(rest)).toEqual(hrefs(orderedModules).filter((href) => href !== "/money" && href !== "/passwords"));
  });

  it("caps pins at three and leaves the rest in the default order", () => {
    const { pinned, rest } = resolvePinnedModules(["/notes", "/vehicle", "/shared", "/documents"]);
    expect(MAX_PINNED_MODULES).toBe(3);
    expect(hrefs(pinned)).toEqual(["/notes", "/vehicle", "/shared"]);
    expect(hrefs(rest)).toContain("/documents");
    expect(rest).toHaveLength(orderedModules.length - 3);
    expect(hrefs(rest)).toEqual(hrefs(orderedModules).filter((href) => !["/notes", "/vehicle", "/shared"].includes(href)));
  });

  it("ignores a malformed preference value", () => {
    expect(resolvePinnedModules("oops" as unknown as string[]).pinned).toEqual([]);
  });
});
