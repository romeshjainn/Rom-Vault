// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VaultSessionError } from "@/lib/vault/errors";
import type { SyncStatus } from "@/lib/sync/types";

const USER = "7f0c1f7e-5d7a-4f43-9d6b-0b1a2c3d4e5f";

const mocks = vi.hoisted(() => {
  const status = { state: "idle", pending: 2, failed: 0, offlineReady: false } as SyncStatus;
  const engine = {
    status,
    offlineEnabled: false,
    syncNow: vi.fn(async () => status),
    setOfflineEnabled: vi.fn(async () => undefined),
    clearLocal: vi.fn(async (options?: { force?: boolean }) =>
      options?.force ? { cleared: true, discardedChanges: 2 } : { cleared: false, pendingChanges: 2, reason: "offline" },
    ),
    stop: vi.fn(async () => undefined),
  };
  const session = {
    status: "unlocked",
    userId: "7f0c1f7e-5d7a-4f43-9d6b-0b1a2c3d4e5f",
    keyringSource: "server",
    hasRecoveryKey: true,
    autoLockMinutes: 5,
    setAutoLockMinutes: vi.fn(),
    lockOnHide: false,
    setLockOnHide: vi.fn(),
    hideGraceSeconds: 30,
    setHideGraceSeconds: vi.fn(),
    lock: vi.fn(),
    changeMasterPassword: vi.fn(async () => undefined),
    regenerateRecoveryKey: vi.fn(async () => ({ recoveryKey: "AAAA-BBBB" })),
    confirmVaultKey: vi.fn(),
    biometricStatus: vi.fn(async () => "unsupported"),
    getVaultKey: vi.fn(),
  };
  const devices = [
    { id: "", label: "Chrome on Windows", created_at: "2026-11-01T00:00:00Z", last_seen_at: new Date().toISOString(), offline_enabled: false },
    { id: "99999999-2222-4333-8444-555555555555", label: "Safari on iOS", created_at: "2026-11-01T00:00:00Z", last_seen_at: "2026-11-20T00:00:00Z", offline_enabled: true },
  ];
  const attachments: Record<string, unknown>[] = [];
  const download = vi.fn(async (): Promise<Uint8Array> => {
    throw new Error("network");
  });
  return { engine, session, devices, attachments, download, pwa: { register: vi.fn(async () => null), disable: vi.fn(async () => ({ unregistered: 0, cleared: 0 })) } };
});

vi.mock("@/lib/vault/session-provider", () => ({ useVaultSession: () => mocks.session }));
vi.mock("@/app/(app)/settings/recovery-actions", () => ({
  getRemoteRecoveryStatus: async () => ({ status: "not-configured", available: true }),
  prepareRemoteRecovery: async () => null,
  saveRemoteRecovery: async () => ({ status: "ok" }),
  removeRemoteRecovery: async () => ({ status: "ok" }),
}));
vi.mock("@/lib/vault-store", () => ({
  useVaultSync: () => ({ engine: mocks.engine, status: mocks.engine.status }),
  useVault: () => ({ preferences: { maskByDefault: true }, bankAccounts: [], creditCards: [], actions: {} }),
}));
vi.mock("@/app/(app)/settings/actions", () => ({
  changeAccountPassword: async () => ({ status: "idle" }),
  deleteAccount: async () => ({ status: "idle" }),
}));
vi.mock("@/app/(auth)/actions", () => ({ getLoginParams: async () => ({ mode: "legacy" }), signOut: async () => undefined, signOutEverywhere: async () => ({ status: "success", userId: USER }) }));
vi.mock("@/lib/pwa/register", () => ({
  isServiceWorkerSupported: () => true,
  registerServiceWorker: mocks.pwa.register,
  disableOfflineShell: mocks.pwa.disable,
  warmAppShell: () => true,
}));
vi.mock("@/lib/files/attachments", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/files/attachments")>()),
  downloadAttachmentCiphertext: mocks.download,
}));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => {
    const result = (table: string) =>
      table === "devices" ? { data: mocks.devices, error: null } : table === "attachments" ? { data: mocks.attachments, error: null } : { data: [], error: null };
    const from = (table: string) => {
      const builder: Record<string, unknown> = {};
      for (const method of ["upsert", "update", "delete", "select", "order", "limit", "eq", "neq", "is", "not", "or", "range"]) {
        builder[method] = () => builder;
      }
      builder.then = (resolve: (value: unknown) => void) => resolve(result(table));
      return builder;
    };
    return {
      from,
      rpc: async (name: string) =>
        name === "list_my_sessions"
          ? {
              data: [
                { id: "s1", created_at: "2026-11-01T00:00:00Z", last_active_at: new Date().toISOString(), user_agent: "Mozilla/5.0 (Windows NT 10.0) Chrome/131.0", ip: "203.0.113.x", not_after: null, is_current: true },
              ],
              error: null,
            }
          : { data: null, error: null },
      auth: {
        getSession: async () => ({ data: { session: null } }),
        getUser: async () => ({ data: { user: { id: USER } }, error: null }),
        signOut: async () => ({ error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      },
    };
  },
}));

const { SecuritySettings } = await import("@/components/settings/security-settings");
const { OfflineSettings } = await import("@/components/settings/offline-settings");
const { DEVICE_ID_KEY_PREFIX } = await import("@/components/account/device-registry");
const { OfflineFilesRow } = await import("@/components/offline/offline-files-row");
const { getOfflineCopy, resetOfflineCopy, setOfflineCopy } = await import("@/lib/sync/offline-copy");
const { syncSummary } = await import("@/components/settings/offline-status");

let container: HTMLDivElement;
let root: Root;

async function flush() {
  for (let i = 0; i < 5; i++) await act(async () => await Promise.resolve());
}

function byText(text: string | RegExp, selector = "*") {
  return [...document.querySelectorAll<HTMLElement>(selector)].find((el) =>
    typeof text === "string" ? el.textContent?.trim() === text : text.test(el.textContent ?? ""),
  );
}

function button(name: string | RegExp) {
  const found = byText(name, "button");
  if (!found) throw new Error(`button not found: ${name}`);
  return found;
}

function setValue(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((query: string) => ({
    matches: query.includes("min-width"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  const deviceId = "12345678-1234-4234-8234-123456789abc";
  localStorage.setItem(`${DEVICE_ID_KEY_PREFIX}${USER}`, deviceId);
  mocks.devices[0].id = deviceId;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  vi.clearAllMocks();
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  localStorage.clear();
});

describe("SecuritySettings", () => {
  it("wires lock controls to the vault session", async () => {
    await act(async () => root.render(<SecuritySettings />));
    await flush();
    expect(byText("Recovery key set")).toBeTruthy();
    act(() => button("Lock now").click());
    expect(mocks.session.lock).toHaveBeenCalledTimes(1);
    const toggle = document.querySelector<HTMLButtonElement>('[aria-label="Lock when hidden"]')!;
    act(() => toggle.click());
    expect(mocks.session.setLockOnHide).toHaveBeenCalledWith(true);
  });

  it("includes the privacy switch", async () => {
    await act(async () => root.render(<SecuritySettings />));
    await flush();
    expect(document.querySelector('[aria-label="Privacy mode"]')).toBeTruthy();
  });

  it("lists devices from the devices table and marks this one", async () => {
    await act(async () => root.render(<SecuritySettings />));
    await flush();
    expect(byText("This device")).toBeTruthy();
    expect(byText("Safari on iOS", "p")).toBeTruthy();
    expect(byText(/Offline on/)).toBeTruthy();
  });

  it("shows a wrong current master password on the field", async () => {
    mocks.session.changeMasterPassword.mockRejectedValueOnce(new VaultSessionError("wrong_password"));
    await act(async () => root.render(<SecuritySettings />));
    act(() => button("Change").click());
    await flush();
    setValue(document.getElementById("master-current") as HTMLInputElement, "not-it");
    setValue(document.getElementById("master-next-password") as HTMLInputElement, "A-Much-Better-Passphrase-1");
    setValue(document.getElementById("master-next-confirm") as HTMLInputElement, "A-Much-Better-Passphrase-1");
    await act(async () => (document.getElementById("change-master-password-form") as HTMLFormElement).requestSubmit());
    await flush();
    expect(mocks.session.changeMasterPassword).toHaveBeenCalledWith("not-it", "A-Much-Better-Passphrase-1", expect.objectContaining({ onProgress: expect.any(Function) }));
    expect(document.getElementById("master-current-error")?.textContent).toBe("Incorrect master password.");
  });

  it("validates the new master password before calling the session", async () => {
    await act(async () => root.render(<SecuritySettings />));
    act(() => button("Change").click());
    await flush();
    setValue(document.getElementById("master-current") as HTMLInputElement, "current");
    setValue(document.getElementById("master-next-password") as HTMLInputElement, "short");
    await act(async () => (document.getElementById("change-master-password-form") as HTMLFormElement).requestSubmit());
    expect(mocks.session.changeMasterPassword).not.toHaveBeenCalled();
    expect(document.getElementById("master-next-password-error")?.textContent).toMatch(/at least 12/);
  });
});

describe("OfflineSettings", () => {
  it("enables offline mode through the engine and registers the service worker", async () => {
    await act(async () => root.render(<OfflineSettings />));
    await flush();
    expect(byText("Off", "span")).toBeTruthy();
    const toggle = document.querySelector<HTMLButtonElement>('[aria-label="Use Vault offline"]')!;
    await act(async () => toggle.click());
    await flush();
    expect(mocks.engine.setOfflineEnabled).toHaveBeenCalledWith(true);
    expect(mocks.pwa.register).toHaveBeenCalled();
  });

  it("syncs on demand and shows pending changes", async () => {
    await act(async () => root.render(<OfflineSettings />));
    await flush();
    expect(byText(/Saved on this device and waiting to sync/)).toBeTruthy();
    await act(async () => button("Sync now").click());
    await flush();
    expect(mocks.engine.syncNow).toHaveBeenCalledTimes(1);
  });

  it("asks before discarding unsynced changes when clearing local data", async () => {
    await act(async () => root.render(<OfflineSettings />));
    await flush();
    act(() => button("Clear").click());
    await flush();
    await act(async () => button("Clear local data").click());
    await flush();
    expect(mocks.engine.clearLocal).toHaveBeenCalledWith({ force: false });
    expect(byText("Discard unsynced changes?")).toBeTruthy();
    await act(async () => button("Discard and clear").click());
    await flush();
    expect(mocks.engine.clearLocal).toHaveBeenLastCalledWith({ force: true });
  });
});

describe("Offline files row", () => {
  const file = { id: "f1", item_id: null, size_bytes: 2048, sha256: "a".repeat(64), wrapped_key: null, deleted: false };

  function filesEngine(cached: string[]) {
    return {
      cachedAttachmentIds: vi.fn(async () => new Set(cached)),
      cacheAttachment: vi.fn(async () => true),
      getCachedAttachment: vi.fn(async () => null),
      removeCachedAttachment: vi.fn(async () => undefined),
    };
  }

  afterEach(() => {
    mocks.attachments.length = 0;
    resetOfflineCopy();
  });

  it("clears the files-missing status once every file is saved on this device", async () => {
    mocks.attachments.push(file);
    setOfflineCopy({ filesSaved: false, filesFailed: true });
    await act(async () => root.render(<OfflineFilesRow engine={filesEngine(["f1"]) as never} userId={USER} online />));
    await flush();
    expect(byText(/All 1 file .* saved on this device/)).toBeTruthy();
    expect(getOfflineCopy()).toMatchObject({ filesSaved: true, filesFailed: false });
  });

  it("keeps a download action and reports missing files when a download fails", async () => {
    mocks.attachments.push(file);
    await act(async () => root.render(<OfflineFilesRow engine={filesEngine([]) as never} userId={USER} online />));
    await flush();
    await act(async () => button(/^Download/).click());
    await flush();
    expect(mocks.download).toHaveBeenCalledTimes(1);
    expect(getOfflineCopy()).toMatchObject({ filesSaved: false, filesFailed: true });
    expect(button(/^Download/)).toBeTruthy();
  });

  it("keeps the last-synced time visible while offline or after an error", () => {
    const status = { state: "idle", pending: 0, failed: 0, offlineReady: true, lastSyncAt: new Date().toISOString() } as SyncStatus;
    expect(syncSummary(status, false)).toMatch(/^Offline\..*Last synced just now\.$/);
    expect(syncSummary({ ...status, state: "error", errorCode: "network" }, true)).toMatch(/Last synced just now\.$/);
    expect(syncSummary({ ...status, lastSyncAt: undefined }, false)).toMatch(/Not synced yet\.$/);
  });
});
