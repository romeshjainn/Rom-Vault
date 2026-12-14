// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VaultSessionError } from "@/lib/vault/errors";
import type { ChangeMasterPasswordOptions, LockNotice } from "@/lib/vault/session-core";

const mocks = vi.hoisted(() => ({
  toast: { success: vi.fn(), error: vi.fn() },
  session: {} as Record<string, unknown>,
}));

vi.mock("sonner", () => ({ toast: mocks.toast }));
vi.mock("@/lib/vault/session-provider", () => ({ useVaultSession: () => mocks.session }));
vi.mock("@/app/(auth)/actions", () => ({ signOut: async () => undefined, getLoginParams: async () => ({ mode: "legacy" }) }));
vi.mock("@/app/(app)/settings/actions", () => ({ changeAccountPassword: async () => ({ status: "idle" }) }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

const { ChangeMasterPasswordDialog } = await import("@/components/settings/change-master-password-dialog");
const { MasterPasswordSection } = await import("@/components/settings/master-password-section");
const { LockScreen } = await import("@/components/lock/lock-screen");

const NEXT = "A-Much-Better-Passphrase-1";
let container: HTMLDivElement;
let root: Root;

function baseSession(overrides: Record<string, unknown> = {}) {
  return {
    status: "unlocked",
    userId: "user-1",
    keyringSource: "server",
    hasRecoveryKey: true,
    unlockRetryAt: null,
    lockNotice: null,
    autoLockMinutes: 5,
    setAutoLockMinutes: vi.fn(),
    lockOnHide: false,
    setLockOnHide: vi.fn(),
    hideGraceSeconds: 30,
    setHideGraceSeconds: vi.fn(),
    lock: vi.fn(),
    unlock: vi.fn(async () => undefined),
    changeMasterPassword: vi.fn(async () => undefined),
    regenerateRecoveryKey: vi.fn(async () => ({ recoveryKey: "AAAA-BBBB" })),
    confirmVaultKey: vi.fn(),
    biometricStatus: vi.fn(async () => "unsupported"),
    ...overrides,
  };
}

function setValue(id: string, value: string) {
  const input = document.getElementById(id) as HTMLInputElement;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

async function submit(formId = "change-master-password-form") {
  await act(async () => (document.getElementById(formId) as HTMLFormElement).requestSubmit());
}

function fill(current = "Old-Passphrase-42!") {
  setValue("master-current", current);
  setValue("master-next-password", NEXT);
  setValue("master-next-confirm", NEXT);
}

const text = () => document.body.textContent ?? "";

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((query: string) => ({
    matches: query.includes("min-width"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  mocks.toast.success.mockReset();
  mocks.session = baseSession();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.innerHTML = "";
});

describe("ChangeMasterPasswordDialog", () => {
  it("validates, marks required fields and focuses the first invalid field", async () => {
    await act(async () => root.render(<ChangeMasterPasswordDialog open onOpenChange={() => {}} />));
    setValue("master-next-password", NEXT);
    setValue("master-next-confirm", "different-value-123");
    await submit();
    expect(mocks.session.changeMasterPassword).not.toHaveBeenCalled();
    expect(document.activeElement?.id).toBe("master-current");
    expect(document.getElementById("master-current")?.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById("master-current")?.getAttribute("aria-required")).toBe("true");
    expect(document.getElementById("master-next-password")?.getAttribute("aria-describedby")).toBe("master-next-password-hint");
    expect(document.getElementById("master-next-confirm-error")?.textContent).toBe("Passwords don't match.");
  });

  it("shows each step while it runs, then confirms and closes", async () => {
    let finish: () => void = () => {};
    const change = vi.fn(
      (_current: string, _next: string, options?: ChangeMasterPasswordOptions) =>
        new Promise<void>((resolve) => {
          options?.onProgress?.("verifying");
          options?.onProgress?.("encrypting");
          finish = resolve;
        }),
    );
    mocks.session = baseSession({ changeMasterPassword: change });
    const onOpenChange = vi.fn();
    await act(async () => root.render(<ChangeMasterPasswordDialog open onOpenChange={onOpenChange} />));
    fill();
    await submit();

    expect(change).toHaveBeenCalledWith("Old-Passphrase-42!", NEXT, expect.objectContaining({ onProgress: expect.any(Function) }));
    const steps = [...document.querySelectorAll('ol[aria-label="Progress"] li')].map((li) => li.textContent);
    expect(steps[0]).toContain("(done)");
    expect(steps[1]).toContain("(in progress)");
    expect(steps[2]).toContain("(waiting)");
    expect(text()).toContain("Encrypting…");
    expect((document.getElementById("master-current") as HTMLInputElement).disabled).toBe(true);

    await act(async () => finish());
    expect(mocks.toast.success).toHaveBeenCalledWith("Master password changed", expect.anything());
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("puts a wrong current password on its field and clears it", async () => {
    mocks.session = baseSession({ changeMasterPassword: vi.fn(async () => Promise.reject(new VaultSessionError("wrong_password"))) });
    await act(async () => root.render(<ChangeMasterPasswordDialog open onOpenChange={() => {}} />));
    fill();
    await submit();
    expect(document.getElementById("master-current-error")?.textContent).toBe("Incorrect master password.");
    expect((document.getElementById("master-current") as HTMLInputElement).value).toBe("");
    expect(document.querySelector('ol[aria-label="Progress"]')).toBeNull();
  });

  it("says nothing changed when saving fails", async () => {
    mocks.session = baseSession({ changeMasterPassword: vi.fn(async () => Promise.reject(new VaultSessionError("network"))) });
    const onOpenChange = vi.fn();
    await act(async () => root.render(<ChangeMasterPasswordDialog open onOpenChange={onOpenChange} />));
    fill();
    await submit();
    expect(document.querySelector('[role="alert"]')?.textContent).toMatch(/hasn't changed/);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect((document.getElementById("master-current") as HTMLInputElement).disabled).toBe(false);
  });
});

describe("MasterPasswordSection", () => {
  it("shows status, opens the change dialog and locks now", async () => {
    await act(async () => root.render(<MasterPasswordSection />));
    expect(text()).toContain("Vault is unlocked on this device");
    expect(text()).toContain("Recovery key set");
    const change = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Change")!;
    await act(async () => change.click());
    expect(document.getElementById("change-master-password-form")).not.toBeNull();
    const lockNow = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Lock now")!;
    await act(async () => lockNow.click());
    expect(mocks.session.lock).toHaveBeenCalled();
  });

  it("offers to create a key when none is set", async () => {
    mocks.session = baseSession({ hasRecoveryKey: false });
    await act(async () => root.render(<MasterPasswordSection />));
    expect(text()).toContain("No recovery key");
    expect([...document.querySelectorAll("button")].some((b) => b.textContent?.trim() === "Create key")).toBe(true);
  });
});

describe("LockScreen notices", () => {
  it.each<[LockNotice, RegExp]>([
    ["password_changed_elsewhere", /Your Master Password was changed on another device/],
    ["password_changed", /Master password changed/],
    ["keys_changed_elsewhere", /Your vault keys changed on another device/],
  ])("explains %s", async (notice, pattern) => {
    mocks.session = baseSession({ status: "locked", lockNotice: notice });
    await act(async () => root.render(<LockScreen claimAutoPrompt={() => false} onForgot={() => {}} />));
    expect(document.querySelector('[role="status"]')?.textContent).toMatch(pattern);
  });

  it("shows no notice after a normal lock", async () => {
    mocks.session = baseSession({ status: "locked" });
    await act(async () => root.render(<LockScreen claimAutoPrompt={() => false} onForgot={() => {}} />));
    expect(text()).toContain("Enter your master password to continue.");
    expect(text()).not.toMatch(/changed/);
  });
});
