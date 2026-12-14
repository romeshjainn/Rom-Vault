// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateVaultKey } from "@/lib/crypto/keys";
import { createFakeEngine, createFakeServices, encryptedRow, USER_ID } from "../store/fake-engine";
import { credential } from "../relations/fixtures";

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), toastMock) }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined, prefetch: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/vault/session-provider", () => ({
  useVaultSession: () => ({ status: "unlocked", userId: USER_ID, getVaultKey: () => null, lock: () => undefined, onLock: () => () => undefined }),
}));

const { VaultStoreProvider } = await import("@/lib/vault-store");
const { PasswordsView } = await import("@/components/passwords/passwords-view");
const { PasswordField } = await import("@/components/passwords/password-field");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SECRET = "Real-Secret-42!";
const PLACEHOLDER = "•".repeat(12);

let container: HTMLDivElement;
let root: Root;
let writeText: ReturnType<typeof vi.fn>;

beforeEach(() => {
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
  writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  toastMock.error.mockReset();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.innerHTML = "";
});

function button(selector: string) {
  const found = document.querySelector<HTMLButtonElement>(selector);
  if (!found) throw new Error(`Missing ${selector}`);
  return found;
}

async function click(selector: string) {
  await act(async () => button(selector).click());
}

async function mountView(view: React.ReactNode) {
  const key = await generateVaultKey();
  const rows = [await encryptedRow(key, "credentials", credential("pw1", { name: "Netflix", password: SECRET }))];
  const engine = createFakeEngine(rows);
  const deps = { userId: USER_ID, getVaultKey: () => key, createEngine: () => engine, createServices: () => createFakeServices() };
  await act(async () => {
    root.render(<VaultStoreProvider deps={deps}>{view}</VaultStoreProvider>);
  });
  await act(async () => {
    await vi.waitFor(() => expect(engine.syncCalls).toBe(1));
  });
}

describe("PasswordField", () => {
  it("decrypts only when shown and drops the value when hidden", async () => {
    const reveal = vi.fn().mockResolvedValue(SECRET);
    await act(async () => root.render(<PasswordField password={PLACEHOLDER} reveal={reveal} onCopied={() => undefined} />));
    expect(reveal).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain(SECRET);

    await click('button[aria-label="Show password"]');
    expect(reveal).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain(SECRET);

    await click('button[aria-label="Hide password"]');
    expect(container.textContent).not.toContain(SECRET);
  });

  it("copies the revealed value, not the placeholder", async () => {
    const onCopied = vi.fn();
    const reveal = vi.fn().mockResolvedValue(SECRET);
    await act(async () => root.render(<PasswordField password={PLACEHOLDER} reveal={reveal} onCopied={onCopied} />));
    await click('button[aria-label="Copy password"]');
    expect(reveal).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(SECRET);
    expect(onCopied).toHaveBeenCalled();
    expect(container.textContent).not.toContain(SECRET);
  });

  it("shows an error and copies nothing when the vault can't open it", async () => {
    const reveal = vi.fn().mockRejectedValue(new Error("locked"));
    await act(async () => root.render(<PasswordField password={PLACEHOLDER} reveal={reveal} onCopied={() => undefined} />));
    await click('button[aria-label="Copy password"]');
    await click('button[aria-label="Show password"]');
    expect(writeText).not.toHaveBeenCalled();
    expect(toastMock.error).toHaveBeenCalledTimes(2);
    expect(button('button[aria-label="Show password"]').getAttribute("aria-pressed")).toBe("false");
  });
});

describe("Credential detail", () => {
  it("keeps the real password out of the page until shown and removes it when hidden", async () => {
    await mountView(<PasswordsView initialId="pw1" />);
    const dialog = () => document.querySelector('[role="dialog"]')!;
    expect(dialog().textContent).toContain("Netflix");
    expect(document.body.textContent).not.toContain(SECRET);

    await click('[role="dialog"] button[aria-label="Show password"]');
    await vi.waitFor(
      async () => {
        await act(async () => undefined);
        expect(dialog().textContent).toContain(SECRET);
      },
      { timeout: 3000 },
    );

    await click('[role="dialog"] button[aria-label="Hide password"]');
    expect(document.body.textContent).not.toContain(SECRET);
  });

  it("copies the decrypted password", async () => {
    await mountView(<PasswordsView initialId="pw1" />);
    await click('[role="dialog"] button[aria-label="Copy password"]');
    await act(async () => {
      await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith(SECRET), { timeout: 3000 });
    });
    expect(document.body.textContent).not.toContain(SECRET);
  });

  it("copies the decrypted password from the list row", async () => {
    await mountView(<PasswordsView />);
    await click('button[aria-label="Copy Netflix password"]');
    await act(async () => {
      await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith(SECRET), { timeout: 3000 });
    });
  });
});
