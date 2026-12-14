// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Release = { versionName: string; versionCode: number; notes?: string; sizeBytes?: number };

const mocks = vi.hoisted(() => ({
  updates: null as unknown,
  check: vi.fn(),
  install: vi.fn(),
  checkWeb: vi.fn(),
}));

vi.mock("@/lib/ota/use-updates", () => ({ useUpdates: () => mocks.updates }));
vi.mock("@/lib/ota/updater", () => ({ checkForUpdate: mocks.checkWeb, restartToUpdate: vi.fn() }));
vi.mock("@/lib/pwa/use-online-status", () => ({ useOnlineStatus: () => true }));
vi.mock("@/lib/native/app-updater", async (load) => ({ ...(await load<typeof import("@/lib/native/app-updater")>()), checkNativeRelease: mocks.check, installNativeRelease: mocks.install }));

const { AppUpdateError } = await import("@/lib/native/app-updater");
const { AppUpdate } = await import("@/components/settings/app-update");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

const snapshot = (status: string, isNative = true) => ({
  status,
  isNative,
  native: { version: "1.0.4", build: 4, nativeApi: 2, builtAt: "2026-12-01T00:00:00.000Z" },
  installed: { id: "abc-1", version: "1.2.3", commit: "abc", builtAt: "2026-12-01T00:00:00.000Z" },
  latest: null,
  lastUpdated: "2026-12-01T00:00:00.000Z",
});

const release: Release = { versionName: "1.1.0", versionCode: 5, notes: "Faster sync", sizeBytes: 2 * 1048576 };

beforeEach(() => {
  mocks.check.mockReset().mockResolvedValue(null);
  mocks.install.mockReset().mockResolvedValue(undefined);
  mocks.checkWeb.mockReset().mockResolvedValue(undefined);
  mocks.updates = snapshot("current");
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

async function render() {
  await act(async () => root.render(<AppUpdate />));
}

const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent?.includes(text));
const tap = async (text: string) => {
  await act(async () => button(text)!.click());
  for (let i = 0; i < 3; i++) await act(async () => await Promise.resolve());
};

describe("<AppUpdate /> native updates", () => {
  it("shows both installed versions and checks web and native together", async () => {
    await render();
    expect(container.textContent).toContain("1.0.4 (4)");
    expect(container.textContent).toContain("1.2.3 (abc)");
    await tap("Check for updates");
    expect(mocks.checkWeb).toHaveBeenLastCalledWith(expect.anything(), { force: true });
    expect(mocks.check).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("Up to date");
  });

  it("says the check failed instead of claiming the app is up to date", async () => {
    mocks.check.mockRejectedValue(new AppUpdateError("network"));
    await render();
    await tap("Check for updates");
    expect(container.textContent).toContain("Couldn't check");
  });

  it("shows version, size, notes and the restart warning; installs only on tap", async () => {
    mocks.check.mockResolvedValue(release);
    await render();
    await tap("Check for updates");
    expect(container.textContent).toContain("Version 1.1.0 · 2.0 MB");
    expect(container.textContent).toContain("Faster sync");
    expect(container.textContent).toContain("may need unlocking");
    expect(mocks.install).not.toHaveBeenCalled();
    await tap("Download and install");
    expect(mocks.install).toHaveBeenCalledWith(release, expect.any(Function));
    expect(container.textContent).toContain("Follow the Android prompt");
  });

  it("shows progress, then failure with retry", async () => {
    mocks.check.mockResolvedValue(release);
    let progress: (f: number) => void = () => {};
    let fail: (e: Error) => void = () => {};
    mocks.install.mockImplementationOnce((_r: Release, on: (f: number) => void) => {
      progress = on;
      return new Promise((_res, rej) => (fail = rej));
    });
    await render();
    await tap("Check for updates");
    await tap("Download and install");
    await act(async () => progress(0.4));
    expect(container.textContent).toContain("Downloading 40%");
    await act(async () => fail(new AppUpdateError("network")));
    expect(container.textContent).toContain("didn't finish");
    expect(button("Retry")).toBeTruthy();
    await tap("Retry");
    expect(mocks.install).toHaveBeenCalledTimes(2);
  });

  it("explains a needed native app and offers its install directly", async () => {
    mocks.updates = snapshot("incompatible");
    mocks.check.mockResolvedValue(release);
    await render();
    await act(async () => await Promise.resolve());
    expect(container.textContent).toContain("needs a newer Android app");
    expect(button("Download and install")).toBeTruthy();
  });

  it("falls back to the APK download when no native release is found", async () => {
    mocks.updates = snapshot("incompatible");
    await render();
    await act(async () => await Promise.resolve());
    expect(container.querySelector('a[href="/downloads/rom-vault.apk"]')).toBeTruthy();
  });

  it("does not touch the native updater in a browser", async () => {
    mocks.updates = snapshot("current", false);
    await render();
    await tap("Check for updates");
    expect(mocks.check).not.toHaveBeenCalled();
  });
});
