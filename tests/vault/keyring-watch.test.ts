import { afterEach, describe, expect, it, vi } from "vitest";
import { createSupabaseKeyringRepo, parseKeyringRecord } from "@/lib/vault/keyring";
import { KEYRING_CHECK_INTERVAL_MS, KEYRING_CHECK_MIN_GAP_MS, watchKeyring } from "@/lib/vault/keyring-watch";
import { fastKdfParams, USER_ID } from "./fixtures";

function fakeEnv() {
  const target = new EventTarget();
  const docTarget = new EventTarget();
  const doc = {
    visibilityState: "visible" as DocumentVisibilityState,
    addEventListener: docTarget.addEventListener.bind(docTarget),
    removeEventListener: docTarget.removeEventListener.bind(docTarget),
  };
  const setVisibility = (value: DocumentVisibilityState) => {
    doc.visibilityState = value;
    docTarget.dispatchEvent(new Event("visibilitychange"));
  };
  return { target, doc, setVisibility };
}

afterEach(() => vi.useRealTimers());

describe("watchKeyring", () => {
  it("checks on start, focus, becoming visible, coming online and remote changes", () => {
    const { target, doc, setVisibility } = fakeEnv();
    const check = vi.fn();
    let remote: () => void = () => {};
    const unsubscribe = vi.fn();
    const stop = watchKeyring({
      check,
      target,
      doc,
      intervalMs: 0,
      minGapMs: 0,
      subscribeRemote: (onChange) => {
        remote = onChange;
        return unsubscribe;
      },
    });
    expect(check).toHaveBeenCalledTimes(1);
    target.dispatchEvent(new Event("focus"));
    expect(check).toHaveBeenCalledTimes(2);
    setVisibility("hidden");
    expect(check).toHaveBeenCalledTimes(2);
    target.dispatchEvent(new Event("focus"));
    expect(check).toHaveBeenCalledTimes(2);
    setVisibility("visible");
    expect(check).toHaveBeenCalledTimes(3);
    target.dispatchEvent(new Event("online"));
    expect(check).toHaveBeenCalledTimes(4);
    remote();
    expect(check).toHaveBeenCalledTimes(5);

    stop();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    target.dispatchEvent(new Event("focus"));
    remote();
    expect(check).toHaveBeenCalledTimes(5);
  });

  it("checks periodically only while visible", () => {
    vi.useFakeTimers();
    const { target, doc, setVisibility } = fakeEnv();
    const check = vi.fn();
    const stop = watchKeyring({ check, target, doc });
    vi.advanceTimersByTime(KEYRING_CHECK_INTERVAL_MS);
    expect(check).toHaveBeenCalledTimes(2);
    doc.visibilityState = "hidden";
    vi.advanceTimersByTime(KEYRING_CHECK_INTERVAL_MS * 3);
    expect(check).toHaveBeenCalledTimes(2);
    setVisibility("visible");
    expect(check).toHaveBeenCalledTimes(3);
    stop();
    vi.advanceTimersByTime(KEYRING_CHECK_INTERVAL_MS * 3);
    expect(check).toHaveBeenCalledTimes(3);
  });

  it("checks on focus at most once per minimum gap, but always when coming online", () => {
    vi.useFakeTimers();
    const { target, doc } = fakeEnv();
    const check = vi.fn();
    const stop = watchKeyring({ check, target, doc, intervalMs: 0 });
    target.dispatchEvent(new Event("focus"));
    expect(check).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(KEYRING_CHECK_MIN_GAP_MS);
    target.dispatchEvent(new Event("focus"));
    target.dispatchEvent(new Event("focus"));
    expect(check).toHaveBeenCalledTimes(2);
    target.dispatchEvent(new Event("online"));
    expect(check).toHaveBeenCalledTimes(3);
    stop();
  });

  it("survives a failing check or subscription", () => {
    const { target, doc } = fakeEnv();
    const stop = watchKeyring({
      check: () => {
        throw new Error("boom");
      },
      target,
      doc,
      intervalMs: 0,
      subscribeRemote: () => {
        throw new Error("no realtime");
      },
    });
    expect(() => target.dispatchEvent(new Event("focus"))).not.toThrow();
    stop();
  });
});

const env = { v: 1 as const, iv: "AAAAAAAAAAAAAAAA", ct: "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB" };

describe("keyring epoch and session plumbing", () => {
  it("parses the unlock epoch and rejects invalid ones, keeping records without it valid", () => {
    const base = { kdf: fastKdfParams(), wrappedKey: env, wrappedKeyRecovery: null, keyVersion: 1, updatedAt: "x" };
    expect(parseKeyringRecord({ ...base, unlockEpoch: 3 }).unlockEpoch).toBe(3);
    expect(parseKeyringRecord(base)).not.toHaveProperty("unlockEpoch");
    expect(parseKeyringRecord({ ...base, unlockEpoch: null })).not.toHaveProperty("unlockEpoch");
    expect(() => parseKeyringRecord({ ...base, unlockEpoch: 0 })).toThrow();
    expect(() => parseKeyringRecord({ ...base, unlockEpoch: "2" })).toThrow();
  });

  it("selects unlock_epoch and maps it", async () => {
    const calls: unknown[][] = [];
    const builder: Record<string, unknown> = {};
    for (const method of ["select", "eq", "maybeSingle"]) {
      builder[method] = (...args: unknown[]) => {
        calls.push([method, ...args]);
        return builder;
      };
    }
    builder.then = (resolve: (value: unknown) => unknown) =>
      Promise.resolve({
        data: { kdf: fastKdfParams(), wrapped_key: env, wrapped_key_recovery: null, key_version: 1, unlock_epoch: 4, updated_at: "t" },
        error: null,
      }).then(resolve);
    const repo = createSupabaseKeyringRepo({ from: () => builder } as never);
    const loaded = await repo.load(USER_ID);
    expect(loaded?.unlockEpoch).toBe(4);
    expect(String(calls.find((c) => c[0] === "select")?.[1])).toContain("unlock_epoch");
  });

  it("checks the session with the vault_session_active RPC", async () => {
    const rpc = vi.fn(async () => ({ data: false, error: null }));
    const repo = createSupabaseKeyringRepo({ rpc } as never);
    expect(await repo.isSessionActive!()).toBe(false);
    expect(rpc).toHaveBeenCalledWith("vault_session_active");
    rpc.mockResolvedValueOnce({ data: true, error: null });
    expect(await repo.isSessionActive!()).toBe(true);
    rpc.mockResolvedValueOnce({ data: null, error: { code: "PGRST202" } } as never);
    await expect(repo.isSessionActive!()).rejects.toMatchObject({ code: "server" });
  });
});
