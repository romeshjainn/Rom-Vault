// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PasswordHealthPanel } from "@/components/passwords/password-health-panel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("PasswordHealthPanel", () => {
  it("collapses to one line when nothing needs attention", async () => {
    await act(async () => root.render(<PasswordHealthPanel health={{ weak: 0, reused: 0, old: 0, attention: 0 }} score={100} label="Great" onSelect={() => undefined} />));
    expect(container.textContent).toBe("All passwords look healthy");
    expect(container.querySelector("button")).toBeNull();
  });

  it("shows the score and counters, and filters by the one tapped", async () => {
    const onSelect = vi.fn();
    await act(async () =>
      root.render(<PasswordHealthPanel health={{ weak: 3, reused: 0, old: 6, attention: 8 }} score={72} label="Good" active="old" onSelect={onSelect} />)
    );
    expect(container.textContent).toContain("Password health72/100 · Good");
    const buttons = [...container.querySelectorAll("button")];
    expect(buttons.map((button) => button.textContent)).toEqual(["3Weak", "0Reused", "6Older than a year"]);
    expect(buttons[1].disabled).toBe(true);
    expect(buttons[2].getAttribute("aria-pressed")).toBe("true");
    await act(async () => buttons[0].click());
    expect(onSelect).toHaveBeenCalledWith("weak");
  });
});
