// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyUpdate,
  clearPwaCaches,
  clearShellCaches,
  disableOfflineShell,
  registerServiceWorker,
  unregisterServiceWorkers,
  warmAppShell,
  warmAppShellAndWait,
  watchForUpdates,
} from "@/lib/pwa/register";
import { FakeCaches, FakeContainer, FakeRegistration, FakeWorker, installFakeContainer, removeFakeContainer } from "./fake-sw-container";

const SW = "https://vault.example/sw.js";

let container: FakeContainer;
let fakeCaches: FakeCaches;

beforeEach(() => {
  container = installFakeContainer();
  fakeCaches = new FakeCaches();
  vi.stubGlobal("caches", fakeCaches);
});

afterEach(() => {
  removeFakeContainer();
  vi.unstubAllGlobals();
});

const asRegistration = (registration: FakeRegistration) => registration as unknown as ServiceWorkerRegistration;
const asWorker = (worker: FakeWorker) => worker as unknown as ServiceWorker;

describe("registerServiceWorker", () => {
  it("registers /sw.js at the root scope and bypasses the HTTP cache for updates", async () => {
    const registration = await registerServiceWorker();
    expect(registration).not.toBeNull();
    expect(container.registerCalls).toEqual([{ url: "/sw.js", options: { scope: "/", type: "classic", updateViaCache: "none" } }]);
  });

  it("returns null when registration fails", async () => {
    container.register = async () => {
      throw new Error("blocked");
    };
    expect(await registerServiceWorker()).toBeNull();
  });

  it("returns null without service worker support", async () => {
    removeFakeContainer();
    expect(await registerServiceWorker()).toBeNull();
    expect(await unregisterServiceWorkers()).toBe(0);
  });
});

describe("watchForUpdates", () => {
  it("reports an already waiting worker when a controller exists", () => {
    container.controller = new FakeWorker(SW);
    const registration = new FakeRegistration();
    registration.waiting = new FakeWorker(SW, "installed");
    const onUpdate = vi.fn();
    watchForUpdates(asRegistration(registration), onUpdate);
    expect(onUpdate).toHaveBeenCalledWith(registration.waiting);
  });

  it("reports a newly installed worker once, and not on first install", () => {
    const registration = new FakeRegistration();
    const onUpdate = vi.fn();
    const stop = watchForUpdates(asRegistration(registration), onUpdate);

    const first = new FakeWorker(SW, "installing");
    registration.installing = first;
    registration.dispatchEvent(new Event("updatefound"));
    first.setState("installed");
    expect(onUpdate).not.toHaveBeenCalled();

    container.controller = new FakeWorker(SW);
    const next = new FakeWorker(SW, "installing");
    registration.installing = next;
    registration.dispatchEvent(new Event("updatefound"));
    next.setState("installed");
    next.setState("installed");
    expect(onUpdate).toHaveBeenCalledTimes(1);

    stop();
    const later = new FakeWorker(SW, "installing");
    registration.installing = later;
    registration.dispatchEvent(new Event("updatefound"));
    later.setState("installed");
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });
});

describe("applyUpdate", () => {
  it("asks the waiting worker to skip waiting and reloads once on controller change", () => {
    const worker = new FakeWorker(SW, "installed");
    const reload = vi.fn();
    applyUpdate(asWorker(worker), reload);
    expect(worker.messages).toEqual([{ type: "SKIP_WAITING" }]);
    container.dispatchEvent(new Event("controllerchange"));
    container.dispatchEvent(new Event("controllerchange"));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe("warmAppShell", () => {
  it("posts the urls to the active worker", () => {
    const registration = new FakeRegistration();
    expect(warmAppShell(asRegistration(registration), ["/"])).toBe(false);
    registration.active = new FakeWorker(SW);
    expect(warmAppShell(asRegistration(registration), [])).toBe(false);
    expect(warmAppShell(asRegistration(registration), ["/", "/documents"])).toBe(true);
    expect(registration.active.messages).toEqual([{ type: "WARM_URLS", urls: ["/", "/documents"] }]);
  });
});

describe("warmAppShellAndWait", () => {
  it("resolves with the worker's report", async () => {
    const registration = new FakeRegistration();
    expect(await warmAppShellAndWait(asRegistration(registration), ["/"])).toBeNull();
    registration.active = new FakeWorker(SW);
    expect(await warmAppShellAndWait(asRegistration(registration), [])).toBeNull();
    registration.active.warmReply = { saved: 1, failed: 1 };
    expect(await warmAppShellAndWait(asRegistration(registration), ["/", "/documents"])).toEqual({ saved: 1, failed: 1 });
    expect(registration.active.messages).toEqual([{ type: "WARM_URLS", urls: ["/", "/documents"] }]);
  });

  it("ignores unrelated replies and gives up after the timeout", async () => {
    const registration = new FakeRegistration();
    registration.active = new FakeWorker(SW);
    const pending = warmAppShellAndWait(asRegistration(registration), ["/"], 50);
    registration.active.ports[0].postMessage({ type: "WARMED" });
    expect(await pending).toBeNull();
  });

  it("returns null when posting fails", async () => {
    const registration = new FakeRegistration();
    registration.active = new FakeWorker(SW);
    registration.active.postMessage = () => {
      throw new Error("detached");
    };
    expect(await warmAppShellAndWait(asRegistration(registration), ["/"])).toBeNull();
  });
});

describe("disabling", () => {
  it("unregisters only the vault worker", async () => {
    const ours = new FakeRegistration();
    ours.active = new FakeWorker(SW);
    const waitingOnly = new FakeRegistration();
    waitingOnly.waiting = new FakeWorker(SW, "installed");
    const foreign = new FakeRegistration();
    foreign.active = new FakeWorker("https://vault.example/other-worker.js");
    container.registrations.push(ours, waitingOnly, foreign);

    expect(await unregisterServiceWorkers()).toBe(2);
    expect(ours.unregistered && waitingOnly.unregistered).toBe(true);
    expect(foreign.unregistered).toBe(false);
  });

  it("deletes every vault cache but keeps the worker when offline mode is disabled", async () => {
    const ours = new FakeRegistration();
    ours.active = new FakeWorker(SW);
    container.registrations.push(ours);
    fakeCaches.names = new Set(["vault-shell-v1", "vault-static-v1", "vault-shell-v0", "unrelated"]);

    expect(await disableOfflineShell()).toEqual({ cleared: 3 });
    expect(ours.unregistered).toBe(false);
    expect([...fakeCaches.names]).toEqual(["unrelated"]);
  });

  it("can delete only the page shells", async () => {
    fakeCaches.names = new Set(["vault-shell-v1", "vault-static-v1", "vault-shell-v0", "unrelated"]);
    expect(await clearShellCaches()).toBe(2);
    expect([...fakeCaches.names]).toEqual(["vault-static-v1", "unrelated"]);
  });

  it("tolerates missing Cache Storage and failing APIs", async () => {
    vi.stubGlobal("caches", undefined);
    expect(await clearPwaCaches()).toBe(0);
    vi.stubGlobal("caches", { keys: async () => Promise.reject(new Error("denied")) });
    expect(await clearPwaCaches()).toBe(0);
    container.getRegistrations = async () => Promise.reject(new Error("denied"));
    expect(await unregisterServiceWorkers()).toBe(0);
  });
});
