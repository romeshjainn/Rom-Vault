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

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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


const tab = () => document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')!;
const headings = () => [...document.querySelectorAll("#strip-panel h3")].map((node) => [...node.childNodes].find((child) => child.nodeType === Node.TEXT_NODE)?.textContent);

describe("bank account screen", () => {
  const full = account("a1", {
    jointHolder: "Joint Person",
    upiId: "salary@hdfc",
    micr: "560240002",
    swift: "HDFCINBB",
    customerId: "C-998",
    nominee: "Nominee Name",
    openedOn: "2020-01-15",
    branchAddress: "1 MG Road",
    customFields: [{ id: "f1", label: "Relationship manager", value: "Asha" }],
    balanceHistory: [{ at: "2026-12-01T10:00:00.000Z", from: 100, to: 200 }],
  });

  it("flips the card to its account details and shows every detail in four sections without accordions", async () => {
    await render(<BankAccountsView />, [{ collection: "bankAccounts", data: full }]);
    expect(document.querySelector("[data-logo=hdfc]")).not.toBeNull();
    expect(document.querySelector("#strip-panel [data-state][data-orientation=vertical]")).toBeNull();
    expect(headings().slice(0, 4)).toEqual(["Overview", "Account information", "Custom fields", "Additional details"]);

    const panel = document.getElementById("strip-panel")!.textContent!;
    for (const text of ["Joint Person", "salary@hdfc", "560240002", "HDFCINBB", "C-998", "Nominee Name", "15-01-2020", "1 MG Road", "Main", "Relationship manager", "Balance history", "Current balance"]) {
      expect(panel).toContain(text);
    }

    expect(text()).not.toContain("5010 0012 3456 78");
    await click(tab());
    await settle(() => expect(text()).toContain("5010 0012 3456 78"));
    expect(text()).toContain("HDFC0000001");
    await click(button("Hide account details"));
    expect(text()).not.toContain("5010 0012 3456 78");
  });

  it("ties the balance to its account in the overview", async () => {
    await render(<BankAccountsView />, [{ collection: "bankAccounts", data: account("a1", { balance: 2500 }) }], false);
    const overview = document.querySelector("#strip-panel section")!;
    expect(overview.textContent).toContain("HDFC Bank •••• 5678");
    expect(overview.textContent).toContain("₹2,500.00");
  });
});

describe("debit card screen", () => {
  it("puts the linked bank first and keeps custom fields reachable without accordions", async () => {
    await render(<DebitCardsView />, [
      { collection: "bankAccounts", data: account("a1") },
      { collection: "debitCards", data: debitCard("d1", "a1") },
    ]);
    expect(headings()).toEqual(["Overview", "Card information", "Custom fields", "Controls and limits", "Related items"]);
    const link = document.querySelector<HTMLAnchorElement>('#strip-panel a[href="/bank-accounts?id=a1"]')!;
    expect(link.textContent).toContain("Linked account");
    expect(link.textContent).toContain("HDFC Bank");
    expect(document.querySelector("#strip-panel [data-state][data-orientation=vertical]")).toBeNull();
    expect(button("Add field")).toBeTruthy();
  });
});

describe("credit card filters and dues", () => {
  const visa = creditCard("c1", undefined, { nickname: "Visa One", network: "visa", outstanding: 0 });
  const amex = creditCard("c2", undefined, {
    nickname: "Amex Gold",
    network: "amex",
    outstanding: 5000,
    statements: [{ id: "b1", statementDate: "2030-01-05", dueDate: "2030-01-25", amount: 1200 }],
  });
  const bare = creditCard("c3", undefined, { nickname: "No Network", network: undefined });
  const seeds: Seed[] = [visa, amex, bare].map((data) => ({ collection: "creditCards", data }));
  const chip = (name: string) => [...document.querySelectorAll<HTMLElement>('[role=group][aria-label="Filter by network"] button')].find((el) => el.textContent === name)!;
  const tabs = () => [...document.querySelectorAll<HTMLElement>('[role="tab"]')].map((el) => el.getAttribute("aria-label")!.split(",")[0]);

  it("offers every network tab and filters the strip", async () => {
    await render(<CreditCardsView />, seeds, false);
    expect([...document.querySelectorAll('[role=group][aria-label="Filter by network"] button')].map((el) => el.textContent)).toEqual([
      "All",
      "Visa",
      "Mastercard",
      "RuPay",
      "Amex",
      "Other",
    ]);
    expect(tabs()).toHaveLength(3);
    await click(chip("Amex"));
    expect(tabs()).toEqual(["Amex Gold"]);
    expect(chip("Amex").getAttribute("aria-pressed")).toBe("true");
    await click(chip("Other"));
    expect(tabs()).toEqual(["No Network"]);
    await click(chip("All"));
    expect(tabs()).toHaveLength(3);
  });

  it("shows a no-results state and a way back", async () => {
    await render(<CreditCardsView />, seeds, false);
    await click(chip("RuPay"));
    expect(text()).toContain("No cards on this network");
    expect(document.querySelector("#strip-panel")).toBeNull();
    await click(button("Show all cards"));
    expect(tabs()).toHaveLength(3);
  });

  it("opens a deep-linked card whatever the filter would hide", async () => {
    await render(<CreditCardsView initialId="c2" />, seeds, false);
    expect(tab().getAttribute("aria-label")).toContain("Amex Gold");
    expect(document.querySelector("#strip-panel h2")?.textContent).toBe("Amex Gold");
  });

  it("shows the due amount and last payment due date against each card", async () => {
    await render(<CreditCardsView />, seeds, false);
    const captions = [...document.querySelectorAll<HTMLElement>('[role="tab"]')].map((el) => el.textContent ?? "");
    const amexCaption = captions.find((value) => value.includes("Amex Gold"))!;
    expect(amexCaption).toContain("₹1,200.00 due");
    expect(amexCaption).toContain("Last payment due 25-01-2030");
    expect(captions.find((value) => value.includes("Visa One"))).toContain("No dues");
    await click(chip("Amex"));
    expect(document.getElementById("strip-panel")!.textContent).toContain("Last payment due date");
  });

  it("hides amounts in the strip when amounts are hidden", async () => {
    await render(<CreditCardsView />, seeds, true);
    const amexCaption = [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find((el) => el.textContent?.includes("Amex Gold"))!;
    expect(amexCaption.textContent).not.toContain("1,200");
  });
});
