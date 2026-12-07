// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateVaultKey } from "@/lib/crypto/keys";
import { createFakeEngine, createFakeServices, encryptedRow, USER_ID } from "../store/fake-engine";
import { doc, vehicle } from "../relations/fixtures";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), loading: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), toast) }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/vehicle",
  useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined, prefetch: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/vault/session-provider", () => ({
  useVaultSession: () => ({ status: "unlocked", userId: USER_ID, getVaultKey: () => null, lock: () => undefined, onLock: () => () => undefined }),
}));

const { VaultStoreProvider } = await import("@/lib/vault-store");
const { VehicleGarage } = await import("@/components/vehicles/vehicle-garage");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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
  window.HTMLElement.prototype.scrollIntoView ??= () => undefined;
  window.HTMLElement.prototype.scrollTo ??= () => undefined;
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

async function renderGarage(initialId?: string) {
  const key = await generateVaultKey();
  const local = createFakeEngine([
    await encryptedRow(key, "documents", doc("d1", { title: "Insurance copy" })),
    await encryptedRow(key, "vehicles", vehicle("v1", { nickname: "Family car", links: [{ collection: "documents", id: "d1" }] })),
  ]);
  const deps = { userId: USER_ID, getVaultKey: () => key, createEngine: () => local, createServices: () => createFakeServices() };
  await act(async () => {
    root.render(
      <VaultStoreProvider deps={deps}>
        <VehicleGarage initialId={initialId} />
      </VaultStoreProvider>
    );
  });
  await act(async () => {
    await vi.waitFor(() => expect(local.syncCalls).toBe(1));
  });
}

describe("VehicleGarage", () => {
  it("shows linked vault documents on the vehicle and links back to them", async () => {
    await renderGarage("v1");
    const link = container.querySelector<HTMLAnchorElement>('a[href="/documents?id=d1"]');
    expect(link?.textContent).toContain("Insurance copy");
    expect(container.textContent).toContain("Linked items");
  });

  it("tells the user when a deep-linked vehicle no longer exists", async () => {
    await renderGarage("gone");
    expect(container.querySelector('[role="status"]')?.textContent).toContain("isn't in your vault any more");
    expect(container.textContent).toContain("Family car");
  });

  it("deletes a vehicle straight away with an undo", async () => {
    await renderGarage("v1");
    const more = container.querySelector<HTMLButtonElement>('[aria-label="More actions for Family car"]')!;
    await act(async () => {
      more.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    const item = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent?.includes("Delete vehicle"))!;
    await act(async () => item.click());
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    const [message, options] = toast.success.mock.lastCall!;
    expect(message).toBe("Family car deleted");
    expect(options.action.label).toBe("Undo");
  });
});
