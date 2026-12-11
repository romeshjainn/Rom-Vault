// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import androidRelease from "@/lib/android-release.json";

const mocks = vi.hoisted(() => ({
  updates: { isNative: false, installed: { id: "abc1234-xyz" } } as { isNative: boolean; installed: { id: string } | null },
  native: vi.fn(async (): Promise<{ version: string; build: number; nativeApi: number; builtAt: string } | null> => null),
}));

vi.mock("@/lib/ota/use-updates", () => ({ useUpdates: () => mocks.updates }));
vi.mock("@/lib/ota/native", () => ({ getNativeInfo: mocks.native }));

const { AndroidAppSettings, androidAppState } = await import("@/components/settings/android-app-settings");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mocks.updates = { isNative: false, installed: { id: "abc1234-xyz" } };
  mocks.native.mockReset().mockResolvedValue(null);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

async function render() {
  await act(async () => root.render(<AndroidAppSettings />));
  for (let i = 0; i < 3; i++) await act(async () => await Promise.resolve());
}

const nativeInfo = (build: number) => ({ version: "1.0.0", build, nativeApi: 2, builtAt: "2026-12-01T00:00:00.000Z" });
const download = () => container.querySelector('a[href="/downloads/rom-vault.apk"]');

describe("androidAppState", () => {
  it("compares the installed native build with the latest release", () => {
    expect(androidAppState(false, undefined, 3)).toBe("browser");
    expect(androidAppState(true, undefined, 3)).toBe("checking");
    expect(androidAppState(true, null, 3)).toBe("outdated");
    expect(androidAppState(true, nativeInfo(2), 3)).toBe("outdated");
    expect(androidAppState(true, nativeInfo(3), 3)).toBe("current");
    expect(androidAppState(true, nativeInfo(4), 3)).toBe("current");
  });
});

describe("<AndroidAppSettings />", () => {
  it("offers the APK in a browser and shows the web version", async () => {
    await render();
    expect(container.textContent).toContain("Latest");
    expect(download()).toBeTruthy();
    expect(container.textContent).toContain("Web version abc1234-xyz — updates automatically");
    expect(mocks.native).not.toHaveBeenCalled();
  });

  it("shows up to date without a download on the current Android app", async () => {
    mocks.updates = { isNative: true, installed: { id: "abc1234-xyz" } };
    mocks.native.mockResolvedValue(nativeInfo(androidRelease.build));
    await render();
    expect(container.textContent).toContain("Up to date");
    expect(download()).toBeNull();
  });

  it("offers the download when the Android app is older", async () => {
    mocks.updates = { isNative: true, installed: null };
    mocks.native.mockResolvedValue(nativeInfo(androidRelease.build - 1));
    await render();
    expect(container.textContent).toContain("App update available");
    expect(download()).toBeTruthy();
    expect(container.textContent).not.toContain("Web version");
  });
});
