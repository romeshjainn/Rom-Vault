// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateVaultKey } from "@/lib/crypto/keys";
import { createFakeEngine, createFakeServices, USER_ID } from "./fake-engine";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined, prefetch: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("@/app/(auth)/actions", () => ({ signOut: async () => undefined, getLoginParams: async () => ({ mode: "legacy" }) }));
vi.mock("@/app/(app)/settings/actions", () => ({ changeAccountPassword: async () => ({ status: "idle" }) }));
vi.mock("@/lib/vault/session-provider", () => ({
  useVaultSession: () => ({ status: "unlocked", userId: USER_ID, getVaultKey: () => null, lock: () => undefined, onLock: () => () => undefined }),
}));

const { VaultStoreProvider } = await import("@/lib/vault-store");
const views: [string, () => Promise<React.ReactNode>][] = [
  ["dashboard", async () => {
    const { DashboardView } = await import("@/components/dashboard/dashboard-view");
    return <DashboardView />;
  }],
  ["documents", async () => {
    const { DocumentsView } = await import("@/components/documents/documents-view");
    return <DocumentsView />;
  }],
  ["bank accounts", async () => {
    const { BankAccountsView } = await import("@/components/bank-accounts/bank-accounts-view");
    return <BankAccountsView />;
  }],
  ["debit cards", async () => {
    const { DebitCardsView } = await import("@/components/debit-cards/debit-cards-view");
    return <DebitCardsView />;
  }],
  ["credit cards", async () => {
    const { CreditCardsView } = await import("@/components/credit-cards/credit-cards-view");
    return <CreditCardsView />;
  }],
  ["passwords", async () => {
    const { PasswordsView } = await import("@/components/passwords/passwords-view");
    return <PasswordsView />;
  }],
  ["notes", async () => {
    const { NotesView } = await import("@/components/notes/notes-view");
    return <NotesView />;
  }],
  ["contacts", async () => {
    const { ContactsView } = await import("@/components/contacts/contacts-view");
    return <ContactsView />;
  }],
  ["vehicles", async () => {
    const { VehicleGarage } = await import("@/components/vehicles/vehicle-garage");
    return <VehicleGarage />;
  }],
];

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("modules with an empty vault", () => {
  it.each(views)("%s renders its designed empty state", async (_name, load) => {
    const key = await generateVaultKey();
    const engine = createFakeEngine();
    const view = await load();
    const deps = { userId: USER_ID, getVaultKey: () => key, createEngine: () => engine, createServices: () => createFakeServices() };
    await act(async () => {
      root.render(<VaultStoreProvider deps={deps}>{view}</VaultStoreProvider>);
    });
    await act(async () => {
      await vi.waitFor(() => expect(engine.syncCalls).toBe(1));
    });
    expect(container.querySelector("section.border-dashed, [class*='border-dashed']")).not.toBeNull();
  });
});
