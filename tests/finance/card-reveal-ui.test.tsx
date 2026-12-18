// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateVaultKey } from "@/lib/crypto/keys";
import type { VaultCollection } from "@/lib/sync/types";
import { account, creditCard, debitCard } from "../relations/fixtures";
import { createFakeEngine, createFakeServices, encryptedRow, USER_ID } from "../store/fake-engine";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined, prefetch: () => undefined }),
  usePathname: () => "/",
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/vault/session-provider", () => ({
  useVaultSession: () => ({ status: "unlocked", userId: USER_ID, getVaultKey: () => null, lock: () => undefined, onLock: () => () => undefined }),
}));
vi.mock("@/components/cards/card-scanner", () => ({ CardScanner: () => null }));
const toast = vi.hoisted(() => ({ success: vi.fn(), dismiss: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), toast) }));

const { VaultStoreProvider, useVault } = await import("@/lib/vault-store");
const { CreditCardsView } = await import("@/components/credit-cards/credit-cards-view");
const { DebitCardsView } = await import("@/components/debit-cards/debit-cards-view");
const { BankAccountsView } = await import("@/components/bank-accounts/bank-accounts-view");
const { DEBIT_CARD_FORM_ID } = await import("@/components/debit-cards/debit-card-form");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
const probe: { vault?: ReturnType<typeof useVault> } = {};
const vault = () => probe.vault!;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  toast.error.mockClear();
  toast.success.mockClear();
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
  window.HTMLElement.prototype.hasPointerCapture ??= () => false;
  window.HTMLElement.prototype.scrollTo = () => undefined;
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
  document.body.innerHTML = "";
});

function Probe({ onVault }: { onVault: (value: ReturnType<typeof useVault>) => void }) {
  onVault(useVault());
  return null;
}

type Seed = { collection: VaultCollection; data: Record<string, unknown> };

async function render(view: React.ReactNode, seeds: Seed[], maskByDefault = true) {
  const key = await generateVaultKey();
  const engine = createFakeEngine([
    await encryptedRow(key, "preferences", { maskByDefault }, { id: "preferences" }),
    ...(await Promise.all(seeds.map(({ collection, data }) => encryptedRow(key, collection, data)))),
  ]);
  const deps = { userId: USER_ID, getVaultKey: () => key, createEngine: () => engine, createServices: () => createFakeServices() };
  await act(async () => {
    root.render(
      <VaultStoreProvider deps={deps}>
        <Probe onVault={(value) => void (probe.vault = value)} />
        {view}
      </VaultStoreProvider>
    );
  });
  await act(async () => {
    await vi.waitFor(() => {
      for (const collection of ["creditCards", "debitCards", "bankAccounts"] as const) {
        expect(vault()[collection]).toHaveLength(seeds.filter((seed) => seed.collection === collection).length);
      }
      expect(vault().preferences.maskByDefault).toBe(maskByDefault);
    });
  });
}

function button(name: string, prefix = false) {
  const found = [...document.querySelectorAll<HTMLElement>("button")].find((el) => {
    const label = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim();
    return prefix ? label.startsWith(name) : label === name;
  });
  if (!found) throw new Error(`No button "${name}"`);
  return found;
}

const click = (el: HTMLElement) => act(async () => el.click());

function input(label: string) {
  const labelEl = [...document.querySelectorAll("label")].find((el) => el.textContent?.startsWith(label));
  if (!labelEl) throw new Error(`No label "${label}"`);
  return document.getElementById(labelEl.htmlFor) as HTMLInputElement;
}

async function typeInto(field: HTMLInputElement, value: string) {
  await act(async () => {
    field.focus();
    valueSetter.call(field, value);
    field.setSelectionRange(value.length, value.length);
    field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
  });
}

async function settle(check: () => unknown) {
  await vi.waitFor(
    async () => {
      await act(async () => undefined);
      await check();
    },
    { timeout: 5000 }
  );
}

const text = () => document.body.textContent ?? "";

describe("credit card number reveal", () => {
  it("keeps the face masked until the card is tapped, then flips to show the number and asks again for CVV and PIN", async () => {
    await render(<CreditCardsView />, [{ collection: "creditCards", data: { ...creditCard("c1"), cvv: "321", pin: "8642" } }], false);
    expect(vault().creditCards[0].number).toBe("••••••••••••0004");
    expect(text()).toContain("•••• •••• •••• 0004");
    expect(text()).not.toContain("5500 0000 0000 0004");
    expect(text()).not.toContain("8642");
    expect(document.querySelector('button[aria-label="Show number"], button[aria-label="Copy number"]')).toBeNull();

    const reveal = vi.spyOn(vault().actions, "reveal");
    await click(document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')!);
    await settle(() => expect(text()).toContain("5500 0000 0000 0004"));
    expect(reveal).toHaveBeenCalledWith("creditCards", "c1");
    expect(text()).not.toContain("321");
    expect(text()).not.toContain("8642");
    await click(button("Show CVV", true));
    expect(text()).toContain("321");
    expect(text()).not.toContain("8642");
    expect(document.activeElement).toBe(button("Copy CVV", true));
    await click(button("Show PIN", true));
    expect(text()).toContain("8642");
    expect(button("Copy CVV", true)).toBeTruthy();
    expect(button("Copy PIN", true)).toBeTruthy();

    await click(button("Hide card details"));
    expect(text()).not.toContain("5500 0000 0000 0004");
    expect(text()).not.toContain("8642");
    expect(text()).toContain("•••• •••• •••• 0004");

    await click(document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')!);
    await settle(() => expect(text()).toContain("5500 0000 0000 0004"));
    expect(text()).not.toContain("8642");
    expect(button("Show PIN", true)).toBeTruthy();
  });

  it("edits a card with its real number, keeping or replacing it on save", async () => {
    await render(<CreditCardsView />, [{ collection: "creditCards", data: creditCard("c1") }]);
    await click(button("Edit Rewards"));
    await settle(() => button("Card details", true));
    await click(button("Card details", true));
    await settle(() => expect(input("Card number").value.replace(/\D/g, "")).toBe("5500000000000004"));

    await act(async () => (document.querySelector("form") as HTMLFormElement).requestSubmit());
    await settle(() => expect(toast.success).toHaveBeenCalledWith("Rewards saved"));
    expect(toast.error).not.toHaveBeenCalled();
    expect((await vault().actions.reveal("creditCards", "c1"))?.number).toBe("5500000000000004");

    await click(button("Edit Rewards"));
    await settle(() => button("Card details", true));
    await click(button("Card details", true));
    await settle(() => expect(input("Card number").value.replace(/\D/g, "")).toBe("5500000000000004"));
    await typeInto(input("Card number"), "4111111111111111");
    await act(async () => (document.querySelector("form") as HTMLFormElement).requestSubmit());
    await settle(async () => expect((await vault().actions.reveal("creditCards", "c1"))?.number).toBe("4111111111111111"));
    expect(vault().creditCards[0].number).toBe("••••••••••••1111");
  });
});

describe("debit card number reveal", () => {
  const seeds: Seed[] = [
    { collection: "bankAccounts", data: account("a1") },
    { collection: "debitCards", data: debitCard("d1", "a1") },
  ];

  it("flips the selected card on tap to show its details, and back again", async () => {
    await render(<DebitCardsView />, seeds);
    expect(text()).not.toContain("4111 1111 1111 1111");
    const tab = document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')!;
    await click(tab);
    await settle(() => expect(text()).toContain("4111 1111 1111 1111"));
    expect(document.activeElement?.getAttribute("role")).toBe("group");
    await act(async () => {
      document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(text()).not.toContain("4111 1111 1111 1111");
    expect(document.activeElement).toBe(tab);
  });

  it("populates the edit form from the revealed card and saves it unchanged", async () => {
    await render(<DebitCardsView />, seeds);
    await click(button("Edit HDFC Bank debit card"));
    await settle(() => expect(input("Card number").value.replace(/\D/g, "")).toBe("4111111111111111"));
    await act(async () => (document.getElementById(DEBIT_CARD_FORM_ID) as HTMLFormElement).requestSubmit());
    await settle(() => expect(toast.success).toHaveBeenCalledWith("Card saved"));
    expect((await vault().actions.reveal("debitCards", "d1"))?.number).toBe("4111111111111111");
  });
});

describe("bank account number reveal", () => {
  it("reveals and hides the account number on demand", async () => {
    await render(<BankAccountsView />, [{ collection: "bankAccounts", data: account("a1") }]);
    expect(vault().bankAccounts[0].accountNumber).toBe("••••••••••5678");
    expect(text()).not.toContain("50100012345678");
    await click(button("Show Account number"));
    await settle(() => expect(text()).toContain("50100012345678"));
    await click(button("Hide Account number"));
    expect(text()).not.toContain("50100012345678");
  });

  it("edits an account with its real number and saves it unchanged", async () => {
    await render(<BankAccountsView />, [{ collection: "bankAccounts", data: account("a1") }]);
    await click(button("Edit account"));
    await settle(() => expect((document.getElementById("bank-accountNumber") as HTMLInputElement).value).toBe("50100012345678"));
    await act(async () => (document.getElementById("bank-account-form") as HTMLFormElement).requestSubmit());
    await settle(() => expect(toast.success).toHaveBeenCalledWith("Bank account saved"));
    expect((await vault().actions.reveal("bankAccounts", "a1"))?.accountNumber).toBe("50100012345678");
  });
});
