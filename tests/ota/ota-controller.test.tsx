// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  toast: vi.fn(),
  cancelBoot: vi.fn(),
  confirmBoot: vi.fn(async () => undefined),
  checkForUpdate: vi.fn(async () => undefined),
  hasBootFailed: vi.fn(() => false),
  snapshot: { status: "unknown", latest: null as null | { id: string } },
  listeners: new Set<() => void>(),
}));

vi.mock("sonner", () => ({ toast: mocks.toast }));
vi.mock("@/lib/sms/native", () => ({ isNativeAndroid: () => true }));
vi.mock("@/lib/pwa/register", () => ({ isServiceWorkerSupported: () => true }));
vi.mock("@/lib/ota/shell-urls", () => ({ OTA_SHELL_URLS: ["/", "/notes"] }));
vi.mock("@/lib/ota/updater", () => ({
  CONFIRM_AFTER_MS: 3000,
  cancelBoot: mocks.cancelBoot,
  confirmBoot: mocks.confirmBoot,
  checkForUpdate: mocks.checkForUpdate,
  hasBootFailed: mocks.hasBootFailed,
  restartToUpdate: vi.fn(),
  getUpdateSnapshot: () => mocks.snapshot,
  subscribeUpdates: (listener: () => void) => {
    mocks.listeners.add(listener);
    return () => mocks.listeners.delete(listener);
  },
}));

const { OtaController } = await import("@/components/ota/ota-controller");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

const setVisibility = (state: "hidden" | "visible") => {
  Object.defineProperty(document, "visibilityState", { configurable: true, value: state });
  document.dispatchEvent(new Event("visibilitychange"));
};

async function render(signedIn = true) {
  await act(async () => root.render(<OtaController signedIn={signedIn} />));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("NODE_ENV", "production");
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { ready: Promise.resolve({}) } });
  for (const fn of [mocks.toast, mocks.cancelBoot, mocks.confirmBoot, mocks.checkForUpdate]) fn.mockClear();
  mocks.hasBootFailed.mockReturnValue(false);
  mocks.snapshot = { status: "unknown", latest: null };
  mocks.listeners.clear();
  window.localStorage.clear();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.unstubAllEnvs();
  Reflect.deleteProperty(navigator, "serviceWorker");
  setVisibility("visible");
});

describe("<OtaController />", () => {
  it("confirms the boot after three seconds, then checks for an update", async () => {
    await render();
    await act(async () => vi.advanceTimersByTimeAsync(2900));
    expect(mocks.confirmBoot).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTimeAsync(200));
    expect(mocks.confirmBoot).toHaveBeenCalledWith(["/", "/notes"]);
    expect(mocks.checkForUpdate).toHaveBeenCalledWith(["/", "/notes"]);
  });

  it("does not confirm a boot that already crashed", async () => {
    mocks.hasBootFailed.mockReturnValue(true);
    await render();
    await act(async () => vi.advanceTimersByTimeAsync(4000));
    expect(mocks.confirmBoot).not.toHaveBeenCalled();
    expect(mocks.checkForUpdate).not.toHaveBeenCalled();
  });

  it("does not count a launch the user left before it was confirmed", async () => {
    await render();
    act(() => setVisibility("hidden"));
    expect(mocks.cancelBoot).toHaveBeenCalledTimes(1);
  });

  it("checks again when the app returns to the foreground, only once signed in", async () => {
    await render();
    await act(async () => vi.advanceTimersByTimeAsync(3100));
    mocks.checkForUpdate.mockClear();
    act(() => setVisibility("visible"));
    expect(mocks.checkForUpdate).toHaveBeenCalledTimes(1);
    await act(async () => root.unmount());
    root = createRoot(container);
    await render(false);
    await act(async () => vi.advanceTimersByTimeAsync(3100));
    mocks.checkForUpdate.mockClear();
    act(() => setVisibility("visible"));
    expect(mocks.checkForUpdate).not.toHaveBeenCalled();
  });

  it("announces a ready update once per build", async () => {
    await render();
    mocks.snapshot = { status: "ready", latest: { id: "bbb-2" } };
    act(() => mocks.listeners.forEach((listener) => listener()));
    act(() => mocks.listeners.forEach((listener) => listener()));
    expect(mocks.toast).toHaveBeenCalledTimes(1);
    expect(mocks.toast.mock.calls[0][0]).toBe("Update ready");
  });
});
