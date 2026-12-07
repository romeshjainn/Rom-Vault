import { afterEach, describe, expect, it, vi } from "vitest";
import { getShownAmountsOverride, resetShownAmounts, setShownAmounts, shownAmounts, subscribeShownAmounts } from "@/lib/show-amounts";

const shown = (masked: boolean) => shownAmounts(masked, getShownAmountsOverride());

describe("shown amounts", () => {
  afterEach(() => resetShownAmounts());

  it("follows the privacy preference until the user overrides it", () => {
    expect(shown(true)).toBe(false);
    expect(shown(false)).toBe(true);
    setShownAmounts(true, true);
    expect(shown(true)).toBe(true);
  });

  it("drops the override when the preference changes or the vault locks", () => {
    setShownAmounts(true, true);
    expect(shown(false)).toBe(true);
    expect(shown(true)).toBe(true);
    setShownAmounts(false, false);
    expect(shown(true)).toBe(false);
    resetShownAmounts();
    expect(shown(false)).toBe(true);
  });

  it("notifies subscribers", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeShownAmounts(listener);
    setShownAmounts(true, true);
    resetShownAmounts();
    unsubscribe();
    setShownAmounts(true, true);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
