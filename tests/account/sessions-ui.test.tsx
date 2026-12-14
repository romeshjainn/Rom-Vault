// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryCache } from "@/lib/query/query-cache";
import { QueryCacheProvider } from "@/lib/query/use-query";

const USER = "7f0c1f7e-5d7a-4f43-9d6b-0b1a2c3d4e5f";
const CURRENT = "0b7f6c1e-3a2d-4e5f-8a9b-1c2d3e4f5a6b";
const OTHER = "11111111-2222-4333-8444-555555555555";

const mocks = vi.hoisted(() => {
  const rpcResults: Record<string, { data?: unknown; error: { code?: string; message?: string } | null }> = {};
  const rpc = vi.fn(async (name: string) => rpcResults[name] ?? { data: null, error: null });
  const tables: Record<string, unknown[]> = { devices: [], security_events: [] };
  const fromCalls: { table: string; ops: unknown[][] }[] = [];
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
    changeMasterPassword: vi.fn(),
    regenerateRecoveryKey: vi.fn(),
    confirmVaultKey: vi.fn(),
    biometricStatus: vi.fn(async () => "unsupported"),
    getVaultKey: vi.fn(),
  };
  return {
    rpc,
    rpcResults,
    tables,
    fromCalls,
    session,
    endClientSession: vi.fn(async () => undefined),
    changeAccountPassword: vi.fn(async (): Promise<Record<string, unknown>> => ({ status: "idle" })),
  };
});

vi.mock("@/lib/vault/session-provider", () => ({ useVaultSession: () => mocks.session }));
vi.mock("@/app/(app)/settings/recovery-actions", () => ({
  getRemoteRecoveryStatus: async () => ({ status: "not-configured", available: true }),
  prepareRemoteRecovery: async () => null,
  saveRemoteRecovery: async () => ({ status: "ok" }),
  removeRemoteRecovery: async () => ({ status: "ok" }),
}));
vi.mock("@/lib/vault-store", () => ({ useVaultSync: () => ({ engine: null, status: null }), useVault: () => ({ preferences: { maskByDefault: true }, bankAccounts: [], creditCards: [], actions: {} }) }));
vi.mock("@/components/settings/use-sync-engine", () => ({ useSyncEngine: () => null }));
vi.mock("@/components/auth/end-client-session", () => ({ endClientSession: mocks.endClientSession }));
vi.mock("@/app/(app)/settings/actions", () => ({
  changeAccountPassword: mocks.changeAccountPassword,
  deleteAccount: async () => ({ status: "idle" }),
}));
vi.mock("@/app/(auth)/actions", () => ({ getLoginParams: async () => ({ mode: "legacy" }), signOut: async () => undefined }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    rpc: mocks.rpc,
    from: (table: string) => {
      const ops: unknown[][] = [];
      mocks.fromCalls.push({ table, ops });
      const builder: Record<string, unknown> = {};
      for (const method of ["upsert", "update", "delete", "select", "order", "limit", "eq", "neq", "is", "not", "or"]) {
        builder[method] = (...args: unknown[]) => {
          ops.push([method, ...args]);
          return builder;
        };
      }
      builder.then = (resolve: (value: unknown) => void) => resolve({ data: mocks.tables[table] ?? [], error: null });
      return builder;
    },
    auth: {
      getSession: async () => ({ data: { session: null } }),
      getUser: async () => ({ data: { user: { id: USER } }, error: null }),
      signOut: async () => ({ error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
    },
  }),
}));

const { SecuritySettings } = await import("@/components/settings/security-settings");

let container: HTMLDivElement;
let root: Root;

async function flush() {
  for (let i = 0; i < 8; i++) await act(async () => await Promise.resolve());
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

const now = new Date().toISOString();

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((query: string) => ({
    matches: query.includes("min-width"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  vi.clearAllMocks();
  mocks.fromCalls.length = 0;
  for (const key of Object.keys(mocks.rpcResults)) delete mocks.rpcResults[key];
  mocks.rpcResults.list_my_sessions = {
    data: [
      { id: CURRENT, created_at: "2026-11-01T00:00:00Z", last_active_at: now, user_agent: "Mozilla/5.0 (Windows NT 10.0) Chrome/131.0", ip: "203.0.113.x", not_after: null, is_current: true },
      {
        id: OTHER,
        created_at: "2026-11-02T00:00:00Z",
        last_active_at: "2026-11-20T00:00:00Z",
        user_agent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Version/18.1 Mobile/15E148 Safari/604.1",
        ip: "198.51.100.7",
        not_after: null,
        is_current: false,
      },
    ],
    error: null,
  };
  mocks.tables.security_events = [
    { id: 2, kind: "signed_in", at: "2026-11-02T00:00:00Z", device: "Safari on iOS", approx_location: "Pune, MH, IN", session_id: OTHER },
    { id: 1, kind: "account_password_changed", at: "2026-11-01T00:00:00Z", device: "Chrome on Windows", approx_location: null, session_id: CURRENT },
  ];
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  localStorage.clear();
});

describe("Sessions & devices", () => {
  it("lists sessions with parsed devices, masked IPs and recorded locations only", async () => {
    await act(async () => root.render(<QueryCacheProvider cache={createQueryCache()}><SecuritySettings /></QueryCacheProvider>));
    await flush();
    const list = document.querySelector('[aria-label="Active sessions"]')!;
    expect(list.querySelectorAll("li")).toHaveLength(2);
    expect(byText("Chrome on Windows", "p")).toBeTruthy();
    expect(byText("This device", "span")).toBeTruthy();
    expect(list.textContent).toContain("IP 198.51.100.x");
    expect(list.textContent).not.toContain("198.51.100.7");
    expect(list.textContent).toContain("Pune, MH, IN (approximate)");
    expect(list.textContent).not.toContain("Location unavailable");
    expect(byText("Master password")).toBeTruthy();
  });

  it("shows recent security activity", async () => {
    await act(async () => root.render(<QueryCacheProvider cache={createQueryCache()}><SecuritySettings /></QueryCacheProvider>));
    await flush();
    const activity = document.querySelector('[aria-label="Recent security activity"]')!;
    expect(activity.textContent).toContain("Sign-in with master password updated");
    expect(activity.textContent).toContain("Safari on iOS · Pune, MH, IN");
  });

  it("revokes one session after confirmation and refreshes", async () => {
    mocks.rpcResults.revoke_my_session = { data: true, error: null };
    await act(async () => root.render(<QueryCacheProvider cache={createQueryCache()}><SecuritySettings /></QueryCacheProvider>));
    await flush();
    act(() => document.querySelector<HTMLButtonElement>('[aria-label="Sign out Safari on iOS"]')!.click());
    await flush();
    const signOutButtons = [...document.querySelectorAll<HTMLButtonElement>("button")].filter((el) => el.textContent?.trim() === "Sign out");
    const confirm = signOutButtons[signOutButtons.length - 1];
    expect(byText("Sign out Safari on iOS?")).toBeTruthy();
    await act(async () => confirm.click());
    await flush();
    expect(mocks.rpc).toHaveBeenCalledWith("revoke_my_session", { p_session_id: OTHER });
    expect(mocks.fromCalls.some((call) => call.table === "devices" && call.ops.some(([method, , value]) => method === "eq" && value === OTHER))).toBe(true);
    expect(mocks.rpc.mock.calls.filter(([name]) => name === "list_my_sessions").length).toBeGreaterThanOrEqual(2);
  });

  it("signs out everywhere and ends this session too", async () => {
    mocks.rpcResults.revoke_all_my_sessions = { data: 2, error: null };
    await act(async () => root.render(<QueryCacheProvider cache={createQueryCache()}><SecuritySettings /></QueryCacheProvider>));
    await flush();
    act(() => button("Sign out everywhere").click());
    await flush();
    expect(byText(/including this one/)).toBeTruthy();
    const buttons = [...document.querySelectorAll<HTMLButtonElement>("button")].filter((el) => el.textContent?.trim() === "Sign out everywhere");
    await act(async () => buttons[buttons.length - 1].click());
    await flush();
    expect(mocks.rpc).toHaveBeenCalledWith("revoke_all_my_sessions", {});
    expect(mocks.endClientSession).toHaveBeenCalledWith(expect.objectContaining({ reason: "signed-out-everywhere", userId: USER }));
  });

  it("ends the session when the server says it was revoked", async () => {
    mocks.rpcResults.list_my_sessions = { error: { code: "42501", message: "VAULT_SESSION_REVOKED" } };
    await act(async () => root.render(<QueryCacheProvider cache={createQueryCache()}><SecuritySettings /></QueryCacheProvider>));
    await flush();
    expect(byText(/This session has ended/)).toBeTruthy();
    act(() => button("Sign in again").click());
    expect(mocks.endClientSession).toHaveBeenCalledWith(expect.objectContaining({ reason: "ended" }));
  });

  it("shows a retryable error state", async () => {
    mocks.rpcResults.list_my_sessions = { error: { message: "fetch failed" } };
    await act(async () => root.render(<QueryCacheProvider cache={createQueryCache()}><SecuritySettings /></QueryCacheProvider>));
    await flush();
    expect(byText(/Sessions couldn't be loaded/)).toBeTruthy();
    mocks.rpcResults.list_my_sessions = { data: [], error: null };
    await act(async () => button("Retry").click());
    await flush();
    expect(byText(/No active sessions were found/)).toBeTruthy();
  });
});
