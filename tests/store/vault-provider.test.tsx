// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateVaultKey } from "@/lib/crypto/keys";
import { createFakeEngine, createFakeServices, encryptedRow, USER_ID, type FakeEngine } from "./fake-engine";

vi.mock("next/navigation", () => ({ usePathname: () => "/notes" }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

const { VaultStoreProvider, useVault, useVaultSync, useTrackAccess } = await import("@/lib/vault-store");
const { VaultContent } = await import("@/components/layout/vault-content");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Notes() {
  const { notes } = useVault();
  useTrackAccess("notes", notes[0]?.id);
  return (
    <ul>
      {notes.map((note) => (
        <li key={note.id}>{note.title}</li>
      ))}
    </ul>
  );
}

function Phase() {
  return <p data-testid="phase">{useVaultSync().phase}</p>;
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function renderWith(engine: FakeEngine, key: CryptoKey) {
  const lockListeners = new Set<() => void>();
  const deps = {
    userId: USER_ID,
    getVaultKey: () => key,
    createEngine: () => engine,
    createServices: () => createFakeServices(),
    loadAccount: (apply: (account: { createdAt?: string | null }) => void) => {
      apply({ createdAt: "2024-03-10T00:00:00.000Z" });
      return () => undefined;
    },
  };
  const onLock = (listener: () => void) => {
    lockListeners.add(listener);
    return () => lockListeners.delete(listener);
  };
  await act(async () => {
    root.render(
      <VaultStoreProvider deps={deps} onLock={onLock}>
        <Phase />
        <VaultContent>
          <Notes />
        </VaultContent>
      </VaultStoreProvider>
    );
  });
  return { lock: () => lockListeners.forEach((listener) => listener()) };
}

describe("VaultStoreProvider", () => {
  it("shows the route skeleton while decrypting, then the decrypted items", async () => {
    const key = await generateVaultKey();
    const engine = createFakeEngine([await encryptedRow(key, "notes", { id: "nt-1", title: "Wi-Fi password" })]);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const syncNow = engine.syncNow;
    engine.syncNow = async () => {
      await gate;
      return syncNow();
    };

    await renderWith(engine, key);
    expect(container.querySelector('[aria-label="Loading notes"], [aria-busy="true"]')).not.toBeNull();
    expect(container.textContent).not.toContain("Wi-Fi password");

    await act(async () => {
      release();
      await vi.waitFor(() => expect(container.querySelector("[data-testid=phase]")?.textContent).toBe("ready"));
    });
    expect(container.textContent).toContain("Wi-Fi password");
    await vi.waitFor(() => expect(engine.enqueued.map((change) => change.id)).toEqual(["nt-1"]));
  });

  it("shows a retryable error state when the vault cannot be loaded", async () => {
    const key = await generateVaultKey();
    const engine = createFakeEngine();
    engine.failNextSync = true;
    await renderWith(engine, key);
    await vi.waitFor(async () => {
      await act(async () => undefined);
      expect(container.textContent).toContain("You're offline");
    });
    const button = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Try again"))!;
    await act(async () => {
      button.click();
      await vi.waitFor(() => expect(container.querySelector("[data-testid=phase]")?.textContent).toBe("ready"));
    });
    expect(container.textContent).not.toContain("You're offline");
  });

  it("wipes decrypted items when the vault locks", async () => {
    const key = await generateVaultKey();
    const engine = createFakeEngine([await encryptedRow(key, "notes", { id: "nt-1", title: "Locker code" })]);
    const { lock } = await renderWith(engine, key);
    await vi.waitFor(async () => {
      await act(async () => undefined);
      expect(container.textContent).toContain("Locker code");
    });
    await act(async () => {
      lock();
      await vi.waitFor(() => expect(engine.stopped).toBe(true));
    });
    expect(container.textContent).not.toContain("Locker code");
  });
});
