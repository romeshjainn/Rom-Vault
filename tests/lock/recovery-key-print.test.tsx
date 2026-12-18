// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock("@/lib/native/back-navigation", () => ({ useBackHandler: () => undefined }));

const { RecoveryKeyStep } = await import("@/components/lock/recovery-key-step");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = "ABCD-EFGH-2345-6789";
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
  vi.restoreAllMocks();
});

describe("RecoveryKeyStep print", () => {
  it("prints a print-only sheet with just the key, and cleans up when it leaves", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await act(async () => root.render(<RecoveryKeyStep recoveryKey={KEY} reason="setup" onDone={() => undefined} />));

    const sheet = document.body.querySelector<HTMLElement>("[data-recovery-print]");
    expect(sheet?.parentElement).toBe(document.body);
    expect(sheet?.className).toContain("hidden");
    expect(sheet?.className).toContain("print:block");
    expect(sheet?.textContent).toContain("Vault recovery key");
    expect(sheet?.textContent).toContain("Keep it offline, away from this device.");
    for (const group of KEY.split("-")) expect(sheet?.textContent).toContain(group);
    expect([...document.body.classList].some((name) => name.startsWith("print:"))).toBe(true);
    expect(container.textContent).toContain("Keep it offline, away from this device.");

    const button = [...container.querySelectorAll("button")].find((item) => item.textContent === "Print")!;
    await act(async () => button.click());
    expect(print).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();

    await act(async () => root.unmount());
    root = createRoot(container);
    expect(document.body.querySelector("[data-recovery-print]")).toBeNull();
    expect(document.body.classList.length).toBe(0);
  });
});
