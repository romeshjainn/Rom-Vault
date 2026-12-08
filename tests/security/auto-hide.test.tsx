// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REVEAL_TIMEOUT_MS } from "@/lib/use-auto-hide";
import { PasswordField } from "@/components/passwords/password-field";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SECRET = "correct-horse-battery";
let container: HTMLDivElement;
let root: Root;
let visibility: DocumentVisibilityState = "visible";

async function reveal() {
  const button = container.querySelector<HTMLButtonElement>('button[aria-label="Show password"]');
  await act(async () => button!.click());
}

beforeEach(() => {
  vi.useFakeTimers();
  visibility = "visible";
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<PasswordField password={"•".repeat(12)} reveal={() => Promise.resolve(SECRET)} onCopied={() => undefined} />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe("revealed secrets hide themselves", () => {
  it("hides after the reveal timeout", async () => {
    await reveal();
    expect(container.textContent).toContain(SECRET);
    act(() => vi.advanceTimersByTime(REVEAL_TIMEOUT_MS - 1));
    expect(container.textContent).toContain(SECRET);
    act(() => vi.advanceTimersByTime(1));
    expect(container.textContent).not.toContain(SECRET);
  });

  it("hides when the app goes to the background", async () => {
    await reveal();
    visibility = "hidden";
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(container.textContent).not.toContain(SECRET);
  });

  it("does nothing while hidden", async () => {
    act(() => vi.advanceTimersByTime(REVEAL_TIMEOUT_MS * 2));
    expect(container.textContent).not.toContain(SECRET);
    await reveal();
    expect(container.textContent).toContain(SECRET);
  });
});
