// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VaultState } from "@/lib/vault-store";
import { account, creditCard, debitCard, doc, note } from "../relations/fixtures";
import { vaultState } from "./fixtures";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  state: null as unknown as VaultState,
  meta: {} as Record<string, { createdAt: string; updatedAt: string; accessedAt?: string }>,
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: mocks.push, replace: () => undefined, refresh: () => undefined, prefetch: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/vault/session-provider", () => ({ useVaultSession: () => ({ status: "unlocked", hasRecoveryKey: true, autoLockMinutes: 5, stayUnlocked: false }) }));
vi.mock("@/lib/vault-store", () => ({
  useVault: () => mocks.state,
  useItemMeta: () => mocks.meta,
}));

const { CommandSearch } = await import("@/components/layout/command-search");
const { DashboardView } = await import("@/components/dashboard/dashboard-view");
const { ProfileFieldRow } = await import("@/components/settings/profile-field-row");
const { validateDateOfBirth } = await import("@/lib/validation");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 29, 12, 0, 0));
  mocks.push.mockReset();
  mocks.meta = {};
  window.matchMedia = ((query: string) => ({
    matches: true,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
  window.HTMLElement.prototype.scrollIntoView ??= () => undefined;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.useRealTimers();
});

async function render(node: React.ReactNode) {
  await act(async () => root.render(node));
}

async function typeInto(input: HTMLInputElement, value: string) {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function key(target: EventTarget, init: KeyboardEventInit) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
  });
}

function buttonByText(scope: ParentNode, text: string) {
  const match = [...scope.querySelectorAll("button")].find((button) => button.textContent?.trim() === text);
  if (!match) throw new Error(`No button "${text}"`);
  return match;
}

describe("CommandSearch", () => {
  beforeEach(() => {
    mocks.state = vaultState({
      notes: [note("n1", { title: "Goa trip", content: "Book the ferry tickets for Friday.", tags: ["holiday"] })],
      documents: [doc("d1", { title: "Passport", tags: ["travel"] })],
    });
    mocks.meta = { d1: { createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-27T00:00:00Z" } };
  });

  it("opens with Ctrl+K, shows recent items, searches note content and opens the deep link with the keyboard", async () => {
    await render(<CommandSearch />);
    await key(window, { key: "k", ctrlKey: true });

    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain("Recent");
    expect(dialog.textContent).toContain("Passport");

    const input = dialog.querySelector("input")!;
    await typeInto(input, "ferry");
    const options = [...dialog.querySelectorAll('[role="option"]')];
    expect(options[0].textContent).toContain("Goa trip");
    expect(options[0].textContent).toContain("Note: Book the ferry tickets for Friday.");
    expect(dialog.querySelector('[role="status"]')?.textContent).toBe("1 matching item");

    await key(input, { key: "Enter" });
    expect(mocks.push).toHaveBeenCalledWith("/notes?id=n1");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it("shows a no-results state and offers add actions matching the query", async () => {
    await render(<CommandSearch />);
    await key(window, { key: "k", metaKey: true });
    const dialog = document.querySelector('[role="dialog"]')!;
    const input = dialog.querySelector("input")!;

    await typeInto(input, "zzzz");
    expect(dialog.textContent).toContain("No results for");

    await typeInto(input, "add note");
    const add = [...dialog.querySelectorAll('[role="option"]')].find((option) => option.textContent?.includes("Add note"));
    expect(add).toBeDefined();
    await act(async () => (add as HTMLElement).click());
    expect(mocks.push).toHaveBeenCalledWith("/notes?new=1");
  });
});

describe("DashboardView", () => {
  it("derives every number from the store and links recent items", async () => {
    mocks.state = vaultState({
      documents: [doc("d1", { title: "Passport", expiresOn: "2026-12-09" }), doc("d2", { title: "PAN" })],
      bankAccounts: [account("a1")],
      debitCards: [debitCard("dc1", "a1", { expiry: "12/30" })],
      creditCards: [creditCard("cc1", undefined, { expiry: "10/26" })],
      notes: [note("n1")],
    });
    mocks.meta = { n1: { createdAt: "2026-11-20T00:00:00Z", updatedAt: "2026-11-20T00:00:00Z" } };
    await render(<DashboardView />);

    for (const label of ["Items", "Documents", "Accounts", "Reminders", "Security", "Backup"]) expect(container.textContent).toContain(label);
    expect(container.textContent).not.toContain("Renewals");
    expect(container.textContent).not.toContain("Total money you own");

    const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/notes?id=n1");
    expect(container.textContent).toContain("Added · Notes");
  });

  it("shows the empty state with an add action when the vault is empty", async () => {
    mocks.state = vaultState();
    await render(<DashboardView />);
    expect(container.textContent).toContain("Nothing stored yet");
    expect(container.textContent).not.toContain("Overview");
    expect(buttonByText(container, "Add item")).toBeDefined();
  });
});

describe("ProfileFieldRow", () => {
  it("validates a date of birth, focuses the field and saves a valid value", async () => {
    const onSave = vi.fn();
    await render(
      <ProfileFieldRow
        label="Date of birth"
        value=""
        icon={<span />}
        type="date"
        optional
        hint="Can't be in the future."
        validate={(value) => validateDateOfBirth(value)}
        display={(value) => `shown ${value}`}
        onSave={onSave}
      />
    );
    await act(async () => (container.querySelector('[aria-label="Add date of birth"]') as HTMLElement).click());
    const input = container.querySelector("input")!;
    expect(input.placeholder).toBe("dd-mm-yyyy");
    expect(input.getAttribute("aria-required")).toBeNull();
    expect(input.getAttribute("aria-describedby")).toBe(`${input.id}-hint`);
    expect(container.querySelector("form")!.noValidate).toBe(true);

    await typeInto(input, "01-01-2030");
    await act(async () => buttonByText(container, "Save changes").click());
    expect(onSave).not.toHaveBeenCalled();
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(`${input.id}-error`)?.textContent).toBe("The date of birth can't be in the future");
    expect(document.activeElement).toBe(input);

    await typeInto(input, "14051990");
    await act(async () => buttonByText(container, "Save changes").click());
    expect(onSave).toHaveBeenCalledWith("1990-05-14");
  });

  it("requires non-optional fields and lets optional ones be cleared", async () => {
    const onName = vi.fn();
    await render(<ProfileFieldRow label="Full name" value="Asha" icon={<span />} onSave={onName} />);
    await act(async () => (container.querySelector('[aria-label="Edit full name"]') as HTMLElement).click());
    const input = container.querySelector("input")!;
    expect(input.getAttribute("aria-required")).toBe("true");
    await typeInto(input, "   ");
    await act(async () => buttonByText(container, "Save changes").click());
    expect(onName).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Enter your full name");

    const onCity = vi.fn();
    await render(<ProfileFieldRow key="city" label="City" value="Pune" icon={<span />} optional onSave={onCity} />);
    await act(async () => (container.querySelector('[aria-label="Edit city"]') as HTMLElement).click());
    await typeInto(container.querySelector("input")!, "");
    await act(async () => buttonByText(container, "Save changes").click());
    expect(onCity).toHaveBeenCalledWith("");
  });
});
