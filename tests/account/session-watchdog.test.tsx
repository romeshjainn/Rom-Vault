// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  let authListener: ((event: string) => void) | null = null;
  return {
    getUser: vi.fn(async (): Promise<{ data: { user: unknown }; error: unknown }> => ({ data: { user: { id: "u" } }, error: null })),
    endClientSession: vi.fn(async (options: { lock?: () => void }) => void options),
    lockAndWipe: vi.fn(() => Promise.resolve()),
    emit: (event: string) => authListener?.(event),
    setListener: (listener: (event: string) => void) => {
      authListener = listener;
    },
  };
});

vi.mock("@/lib/vault/session-provider", () => ({ useVaultSession: () => ({ userId: "user-1", lockAndWipe: mocks.lockAndWipe }) }));
vi.mock("@/components/auth/end-client-session", () => ({ endClientSession: mocks.endClientSession }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getUser: mocks.getUser,
      onAuthStateChange: (listener: (event: string) => void) => {
        mocks.setListener(listener);
        return { data: { subscription: { unsubscribe: () => undefined } } };
      },
    },
  }),
}));

const { SessionWatchdog, SESSION_CHECK_INTERVAL_MS, SESSION_CHECK_MIN_GAP_MS } = await import("@/components/auth/session-watchdog");
const { shareKeyringLoads } = await import("@/lib/vault/keyring-signal");
const { markSigningOut, notifySessionEnded } = await import("@/lib/auth/session-signal");

let root: Root;

async function flush() {
  for (let i = 0; i < 5; i++) await act(async () => await Promise.resolve());
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.clearAllMocks();
  markSigningOut(false);
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("SessionWatchdog", () => {
  it("re-checks on focus and ends a revoked session", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: { name: "AuthApiError", status: 403, code: "session_not_found" } });
    await act(async () => root.render(<SessionWatchdog />));
    vi.setSystemTime(Date.now() + SESSION_CHECK_MIN_GAP_MS + 1);
    await act(async () => window.dispatchEvent(new Event("focus")));
    await flush();
    expect(mocks.getUser).toHaveBeenCalledTimes(1);
    expect(mocks.endClientSession).toHaveBeenCalledWith(expect.objectContaining({ reason: "ended", userId: "user-1" }));
    mocks.endClientSession.mock.calls[0][0].lock?.();
    expect(mocks.lockAndWipe).toHaveBeenCalledTimes(1);
  });

  it("skips the periodic check right after the vault loaded the keyring", async () => {
    await act(async () => root.render(<SessionWatchdog engine={{ stop: async () => undefined }} />));
    vi.advanceTimersByTime(SESSION_CHECK_INTERVAL_MS - 1_000);
    await shareKeyringLoads<{ load(userId: string): Promise<{ unlockEpoch: number }> }>({ load: async () => ({ unlockEpoch: 1 }) }).load("user-1");
    await act(async () => vi.advanceTimersByTime(1_000));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 5)));
    await flush();
    expect(mocks.getUser).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTime(SESSION_CHECK_INTERVAL_MS));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 5)));
    await flush();
    expect(mocks.getUser).toHaveBeenCalledTimes(1);
  });

  it("throttles focus checks and ignores outages", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: { name: "AuthRetryableFetchError", status: 0 } });
    await act(async () => root.render(<SessionWatchdog />));
    await act(async () => window.dispatchEvent(new Event("focus")));
    expect(mocks.getUser).not.toHaveBeenCalled();
    vi.setSystemTime(Date.now() + SESSION_CHECK_MIN_GAP_MS + 1);
    await act(async () => window.dispatchEvent(new Event("focus")));
    await flush();
    expect(mocks.getUser).toHaveBeenCalledTimes(1);
    expect(mocks.endClientSession).not.toHaveBeenCalled();
  });

  it("reacts to SIGNED_OUT and cross-tab notices, but not to a deliberate sign-out", async () => {
    await act(async () => root.render(<SessionWatchdog />));
    act(() => mocks.emit("SIGNED_OUT"));
    expect(mocks.endClientSession).toHaveBeenCalledTimes(1);
    act(() => notifySessionEnded("password-changed", { broadcast: false }));
    expect(mocks.endClientSession).toHaveBeenLastCalledWith(expect.objectContaining({ reason: "password-changed" }));
    mocks.endClientSession.mockClear();
    markSigningOut();
    act(() => mocks.emit("SIGNED_OUT"));
    expect(mocks.endClientSession).not.toHaveBeenCalled();
  });
});
