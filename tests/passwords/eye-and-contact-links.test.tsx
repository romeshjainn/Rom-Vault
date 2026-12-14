// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateVaultKey } from "@/lib/crypto/keys";
import { credentialLinksOfContact } from "@/lib/credentials";
import { createFakeEngine, createFakeServices, encryptedRow, USER_ID } from "../store/fake-engine";
import { contact, credential } from "../relations/fixtures";

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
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
const { PasswordInput } = await import("@/components/auth/password-input");
const { ContactDetail } = await import("@/components/contacts/contact-detail");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SECRET = "Real-Secret-42!";
let container: HTMLDivElement;
let root: Root;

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
});

describe("password eye button", () => {
  it("is centred with flex, not a translate that the press state overrides", async () => {
    await act(async () => root.render(<PasswordInput id="pw" />));
    const eye = container.querySelector<HTMLButtonElement>("button")!;
    expect(eye.className).not.toContain("-translate-y-1/2");
    expect(eye.className).toContain("active:not-aria-[haspopup]:translate-y-0");
    expect(eye.parentElement!.className).toMatch(/inset-y-0.*flex.*items-center/);
  });

  it("toggles on the first tap and neither steals focus nor submits", async () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    await act(async () =>
      root.render(
        <form onSubmit={onSubmit}>
          <PasswordInput id="pw" />
        </form>
      )
    );
    const input = container.querySelector<HTMLInputElement>("input")!;
    input.focus();
    const eye = container.querySelector<HTMLButtonElement>("button")!;
    const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    await act(async () => {
      eye.dispatchEvent(down);
      eye.click();
    });
    expect(down.defaultPrevented).toBe(true);
    expect(input.type).toBe("text");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(container.querySelector("button")!.getAttribute("aria-pressed")).toBe("true");
  });

  it("no owned absolutely-centred button uses the overridable translate", () => {
    for (const file of [
      "components/auth/password-input.tsx",
      "components/passwords/passwords-toolbar.tsx",
      "components/passwords/username-field.tsx",
      "components/contacts/contacts-view.tsx",
    ]) {
      const offenders = readFileSync(file, "utf8")
        .split("\n")
        .filter((line) => line.includes("-translate-y-1/2") && /size-(10|11)\b/.test(line));
      expect(offenders, file).toEqual([]);
    }
  });
});

describe("contact linked passwords", () => {
  it("finds sign-in, recovery and two-factor links", () => {
    const mail = contact("c1");
    const links = credentialLinksOfContact(
      [
        credential("a", { name: "A", emailContactIds: ["c1"] }),
        credential("b", { name: "B", recoveryContactIds: ["c1"] }),
        credential("c", { name: "C", twoFactor: true, twoFactorContactId: "c1" }),
        credential("d", { name: "D" }),
      ],
      [mail],
      "c1"
    );
    expect(links.map((l) => [l.credential.id, l.roles])).toEqual([
      ["a", ["sign-in"]],
      ["b", ["recovery"]],
      ["c", ["two-factor"]],
    ]);
  });

  it("shows the linked login, reveals through the vault, hides again and links to Passwords", async () => {
    const key = await generateVaultKey();
    const mail = contact("c1");
    const rows = [
      await encryptedRow(key, "contacts", mail),
      await encryptedRow(key, "credentials", credential("pw1", { name: "Netflix", username: "me@example.com", password: SECRET, emailContactIds: ["c1"] })),
    ];
    const engine = createFakeEngine(rows);
    const deps = { userId: USER_ID, getVaultKey: () => key, createEngine: () => engine, createServices: () => createFakeServices() };
    await act(async () => {
      root.render(
        <VaultStoreProvider deps={deps}>
          <ContactDetail contact={mail} onProfile={false} open onOpenChange={() => undefined} onEdit={() => undefined} onMakePrimary={() => undefined} onDelete={() => undefined} />
        </VaultStoreProvider>
      );
    });
    await vi.waitFor(async () => {
      await act(async () => undefined);
      expect(document.body.textContent).toContain("Netflix");
    });
    const dialog = () => document.querySelector('[role="dialog"]')!;
    expect(dialog().textContent).toContain("me@example.com");
    expect(dialog().textContent).not.toContain(SECRET);
    const link = dialog().querySelector<HTMLAnchorElement>('a[href="/passwords?id=pw1"]');
    expect(link?.textContent).toContain("View in Passwords");

    await act(async () => dialog().querySelector<HTMLButtonElement>('button[aria-label="Show password"]')!.click());
    await vi.waitFor(async () => {
      await act(async () => undefined);
      expect(dialog().textContent).toContain(SECRET);
    }, { timeout: 3000 });
    await act(async () => dialog().querySelector<HTMLButtonElement>('button[aria-label="Hide password"]')!.click());
    expect(document.body.textContent).not.toContain(SECRET);
  });
});
