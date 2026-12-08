// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { toast } from "sonner";
import { CLIPBOARD_BLIND_CLEAR_MS, CLIPBOARD_CLEAR_MS, cancelClipboardClear, copyText } from "@/lib/use-copy";

let clipboard = "";
let readState: PermissionState = "granted";
let focused = true;

const writeText = vi.fn(async (value: string) => {
  clipboard = value;
});
const readText = vi.fn(async () => clipboard);

async function flush() {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

beforeEach(() => {
  vi.useFakeTimers();
  clipboard = "";
  readState = "granted";
  focused = true;
  writeText.mockClear();
  readText.mockClear();
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText, readText } });
  Object.defineProperty(navigator, "permissions", {
    configurable: true,
    value: { query: vi.fn(async () => ({ state: readState })) },
  });
  vi.spyOn(document, "hasFocus").mockImplementation(() => focused);
});

afterEach(() => {
  cancelClipboardClear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("copyText clipboard auto-clear", () => {
  it("says when the clipboard clears and clears after 30s when unchanged", async () => {
    expect(await copyText("s3cret", "Password")).toBe(true);
    expect(toast.success).toHaveBeenCalledWith("Copied password", { description: "Clipboard clears in 30s" });
    expect(clipboard).toBe("s3cret");
    await vi.advanceTimersByTimeAsync(CLIPBOARD_CLEAR_MS - 1);
    expect(clipboard).toBe("s3cret");
    await vi.advanceTimersByTimeAsync(1);
    await flush();
    expect(clipboard).toBe("");
  });

  it("does not clear when the clipboard changed (verified by read)", async () => {
    await copyText("s3cret", "Password");
    clipboard = "something else";
    await vi.advanceTimersByTimeAsync(CLIPBOARD_CLEAR_MS);
    await flush();
    expect(clipboard).toBe("something else");
  });

  it("without read permission, skips the clear only after an in-app copy", async () => {
    readState = "prompt";
    await copyText("s3cret", "Password");
    await vi.advanceTimersByTimeAsync(CLIPBOARD_CLEAR_MS);
    await flush();
    expect(readText).not.toHaveBeenCalled();
    expect(clipboard).toBe("");

    await copyText("other", "Password");
    document.dispatchEvent(new Event("copy"));
    clipboard = "user copied this";
    await vi.advanceTimersByTimeAsync(CLIPBOARD_CLEAR_MS);
    await flush();
    expect(clipboard).toBe("user copied this");

    await copyText("third", "Password");
    window.dispatchEvent(new Event("blur"));
    await vi.advanceTimersByTimeAsync(CLIPBOARD_CLEAR_MS);
    await flush();
    expect(clipboard).toBe("");
  });

  it("without read permission, still clears a recent copy after the user switched apps", async () => {
    readState = "prompt";
    await copyText("s3cret", "Password");
    window.dispatchEvent(new Event("blur"));
    focused = false;
    await vi.advanceTimersByTimeAsync(CLIPBOARD_CLEAR_MS);
    await flush();
    expect(clipboard).toBe("s3cret");
    focused = true;
    window.dispatchEvent(new Event("focus"));
    await flush();
    expect(clipboard).toBe("");
  });

  it("without read permission, leaves the clipboard alone when the user returns much later", async () => {
    readState = "prompt";
    await copyText("s3cret", "Password");
    window.dispatchEvent(new Event("blur"));
    focused = false;
    clipboard = "copied in another app";
    await vi.advanceTimersByTimeAsync(CLIPBOARD_BLIND_CLEAR_MS + 1);
    focused = true;
    window.dispatchEvent(new Event("focus"));
    await flush();
    expect(clipboard).toBe("copied in another app");
  });

  it("defers until focus returns, then verifies before clearing", async () => {
    await copyText("s3cret", "Password");
    focused = false;
    await vi.advanceTimersByTimeAsync(CLIPBOARD_CLEAR_MS);
    await flush();
    expect(clipboard).toBe("s3cret");
    focused = true;
    window.dispatchEvent(new Event("focus"));
    await flush();
    expect(clipboard).toBe("");
  });

  it("a newer copy replaces the pending clear", async () => {
    await copyText("first", "Password");
    await vi.advanceTimersByTimeAsync(20_000);
    await copyText("second", "Password");
    await vi.advanceTimersByTimeAsync(15_000);
    await flush();
    expect(clipboard).toBe("second");
    await vi.advanceTimersByTimeAsync(15_000);
    await flush();
    expect(clipboard).toBe("");
  });

  it("can opt out with clearAfterMs: null", async () => {
    await copyText("https://example.test", "Link", { clearAfterMs: null });
    expect(toast.success).toHaveBeenCalledWith("Copied link");
    await vi.advanceTimersByTimeAsync(CLIPBOARD_CLEAR_MS * 2);
    await flush();
    expect(clipboard).toBe("https://example.test");
  });

  it("reports failures without scheduling", async () => {
    writeText.mockRejectedValueOnce(new Error("denied"));
    expect(await copyText("x", "Password")).toBe(false);
    expect(toast.error).toHaveBeenCalledWith("Couldn't copy password");
    expect(vi.getTimerCount()).toBe(0);
  });
});
