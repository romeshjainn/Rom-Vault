// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ native: true }));

vi.mock("@/lib/sms/native", () => ({ isNativeAndroid: () => env.native }));
vi.mock("@/lib/ota/native", () => ({
  LEGACY_NATIVE_API: 1,
  getNativeInfo: async () => ({ version: "1.0.4", build: 4, nativeApi: 2, builtAt: "2026-12-01T00:00:00.000Z" }),
}));

const RUNNING = { id: "aaa1111-1", version: "1.0.0", commit: "aaa1111", builtAt: "2026-12-01T10:00:00.000Z" };
const NEXT = { id: "bbb2222-2", version: "1.0.1", commit: "bbb2222", builtAt: "2026-12-02T10:00:00.000Z" };

type Reply = Record<string, unknown>;

function fakeWorker(replies: Record<string, Reply | (() => Reply)>) {
  const sent: { type: string; nativeApi: number; channel: string; runningId: string }[] = [];
  const active = {
    postMessage(message: { type: string; nativeApi: number; channel: string; runningId: string }, ports: MessagePort[]) {
      sent.push(message);
      const reply = replies[message.type];
      ports[0].postMessage(typeof reply === "function" ? reply() : (reply ?? { ok: false }));
    },
  };
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { getRegistration: async () => ({ active }), controller: active },
  });
  return sent;
}

async function load() {
  vi.resetModules();
  vi.stubEnv("VAULT_BUILD_ID", RUNNING.id);
  vi.stubEnv("VAULT_BUILT_AT", RUNNING.builtAt);
  vi.stubEnv("VAULT_VERSION", RUNNING.version);
  vi.stubEnv("VAULT_COMMIT", RUNNING.commit);
  vi.stubEnv("VAULT_CHANNEL", "production");
  return import("@/lib/ota/updater");
}

beforeEach(() => {
  env.native = true;
  window.localStorage.clear();
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "serviceWorker");
});

describe("native update check", () => {
  it("downloads an available build and reports it ready, sending the native level and channel", async () => {
    const sent = fakeWorker({
      OTA_CHECK: { ok: true, status: "available", latest: NEXT, confirmed: RUNNING },
      OTA_STAGE: { ok: true, status: "ready", latest: NEXT, confirmed: RUNNING },
    });
    const { checkForUpdate, getUpdateSnapshot } = await load();
    await checkForUpdate(["/"]);
    expect(sent.map((message) => message.type)).toEqual(["OTA_CHECK", "OTA_STAGE"]);
    expect(sent[0]).toMatchObject({ nativeApi: 2, channel: "production", runningId: RUNNING.id });
    expect(getUpdateSnapshot()).toMatchObject({ status: "ready", latest: NEXT, installed: RUNNING });
  });

  it("reports a failed download, keeps the installed build and retries at the next trigger", async () => {
    let stage: Reply = { ok: false, reason: "integrity" };
    const sent = fakeWorker({
      OTA_CHECK: { ok: true, status: "available", latest: NEXT, confirmed: RUNNING },
      OTA_STAGE: () => stage,
    });
    const { checkForUpdate, getUpdateSnapshot } = await load();
    await checkForUpdate(["/"]);
    expect(getUpdateSnapshot()).toMatchObject({ status: "download-failed", installed: RUNNING });
    stage = { ok: true, status: "ready", latest: NEXT, confirmed: RUNNING };
    await checkForUpdate(["/"]);
    expect(getUpdateSnapshot().status).toBe("ready");
    expect(sent.filter((message) => message.type === "OTA_STAGE")).toHaveLength(2);
  });

  it("never downloads a build that needs a newer app", async () => {
    const sent = fakeWorker({ OTA_CHECK: { ok: true, status: "incompatible", latest: NEXT, confirmed: RUNNING } });
    const { checkForUpdate, getUpdateSnapshot } = await load();
    await checkForUpdate(["/"]);
    expect(getUpdateSnapshot().status).toBe("incompatible");
    expect(sent.map((message) => message.type)).toEqual(["OTA_CHECK"]);
  });

  it("shows a rollback as a failed update", async () => {
    fakeWorker({ OTA_CHECK: { ok: true, status: "rolled-back", latest: NEXT, confirmed: RUNNING } });
    const { checkForUpdate, getUpdateSnapshot } = await load();
    await checkForUpdate(["/"]);
    expect(getUpdateSnapshot().status).toBe("rolled-back");
  });

  it("says the check failed when the worker or the manifest is unavailable", async () => {
    fakeWorker({ OTA_CHECK: { ok: false, reason: "invalid-manifest" } });
    const { checkForUpdate, getUpdateSnapshot } = await load();
    await checkForUpdate(["/"]);
    expect(getUpdateSnapshot().status).toBe("failed");
  });

  it("does nothing offline, and checks at most every five minutes unless forced", async () => {
    const sent = fakeWorker({ OTA_CHECK: { ok: true, status: "current", latest: RUNNING, confirmed: RUNNING } });
    const { checkForUpdate } = await load();
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    await checkForUpdate(["/"], { force: true });
    expect(sent).toHaveLength(0);
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    await checkForUpdate(["/"]);
    await checkForUpdate(["/"]);
    expect(sent).toHaveLength(1);
    await checkForUpdate(["/"], { force: true });
    expect(sent).toHaveLength(2);
  });

  it("confirms a build that has been running long enough, but not after a reported crash", async () => {
    const sent = fakeWorker({
      OTA_CHECK: { ok: true, status: "installing", latest: RUNNING, confirmed: null },
      OTA_CONFIRM: { ok: true, confirmed: RUNNING },
      OTA_FAIL: { ok: true },
    });
    vi.spyOn(performance, "now").mockReturnValue(10_000);
    const { checkForUpdate, getUpdateSnapshot } = await load();
    await checkForUpdate(["/"]);
    expect(sent.map((message) => message.type)).toEqual(["OTA_CHECK", "OTA_CONFIRM"]);
    expect(getUpdateSnapshot().status).toBe("current");

    const crashed = fakeWorker({ OTA_CHECK: { ok: true, status: "installing", latest: RUNNING, confirmed: null }, OTA_FAIL: { ok: true } });
    const again = await load();
    again.markBootFailed();
    await again.checkForUpdate(["/"]);
    expect(crashed.map((message) => message.type)).toEqual(["OTA_FAIL", "OTA_CHECK"]);
  });
});

describe("web update check", () => {
  it("compares the published build with the running one, and reports an unreadable manifest", async () => {
    env.native = false;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockResolvedValueOnce(Response.json({ schema: 1, ...NEXT, channel: "production", minNativeApi: 1, assets: { "/_next/static/a.js": "a".repeat(64) } }));
    const { checkForUpdate, getUpdateSnapshot } = await load();
    await checkForUpdate(["/"]);
    expect(getUpdateSnapshot()).toMatchObject({ status: "available", latest: { id: NEXT.id } });
    fetchMock.mockResolvedValueOnce(new Response("nope", { status: 500 }));
    await checkForUpdate(["/"], { force: true });
    expect(getUpdateSnapshot().status).toBe("failed");
    vi.unstubAllGlobals();
  });
});
