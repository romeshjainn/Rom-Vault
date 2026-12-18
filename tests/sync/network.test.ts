import "fake-indexeddb/auto";
import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSyncEngine, type SyncEngine } from "@/lib/sync/engine";
import { createNetworkSource, type NetworkSource } from "@/lib/sync/network";
import { FakeRemote, makeEnvelope } from "./fake-remote";

const mocks = vi.hoisted(() => ({
  available: [] as string[],
  connected: true,
  statusListener: null as ((status: { connected: boolean }) => void) | null,
  resumeListener: null as (() => void) | null,
  networkImported: vi.fn(),
  removeNetwork: vi.fn(async () => undefined),
}));

vi.mock("@capacitor/network", () => {
  mocks.networkImported();
  return {
    Network: {
      getStatus: async () => ({ connected: mocks.connected, connectionType: mocks.connected ? "wifi" : "none" }),
      addListener: async (_event: string, listener: (status: { connected: boolean }) => void) => {
        mocks.statusListener = listener;
        return { remove: mocks.removeNetwork };
      },
    },
  };
});

vi.mock("@capacitor/app", () => ({
  App: {
    addListener: async (_event: string, listener: () => void) => {
      mocks.resumeListener = listener;
      return { remove: async () => undefined };
    },
  },
}));

let target: EventTarget;

beforeEach(() => {
  mocks.available = [];
  mocks.connected = true;
  mocks.statusListener = null;
  mocks.resumeListener = null;
  mocks.networkImported.mockClear();
  mocks.removeNetwork.mockClear();
  target = new EventTarget();
  Object.assign(target, {
    Capacitor: { isNativePlatform: () => true, isPluginAvailable: (name: string) => mocks.available.includes(name) },
  });
  vi.stubGlobal("window", target);
  vi.stubGlobal("navigator", { onLine: false });
});

afterEach(() => vi.unstubAllGlobals());

describe("network source", () => {
  it("uses the Capacitor Network plugin when it is available", async () => {
    mocks.available = ["Network"];
    const source = createNetworkSource();
    const events: boolean[] = [];
    const unsubscribe = source.subscribe((online) => events.push(online));
    expect(source.isOnline()).toBe(false);

    await vi.waitFor(() => expect(source.isOnline()).toBe(true));
    expect(events).toEqual([true]);

    target.dispatchEvent(new Event("offline"));
    expect(events).toEqual([true]);

    mocks.statusListener?.({ connected: false });
    expect(source.isOnline()).toBe(false);
    mocks.statusListener?.({ connected: false });
    mocks.statusListener?.({ connected: true });
    expect(events).toEqual([true, false, true]);

    unsubscribe();
    await vi.waitFor(() => expect(mocks.removeNetwork).toHaveBeenCalledOnce());
  });

  it("falls back to navigator.onLine and window events without the plugin", async () => {
    const source = createNetworkSource();
    const events: boolean[] = [];
    source.subscribe((online) => events.push(online));
    expect(source.isOnline()).toBe(false);

    vi.stubGlobal("navigator", { onLine: true });
    target.dispatchEvent(new Event("online"));
    target.dispatchEvent(new Event("offline"));
    expect(source.isOnline()).toBe(true);
    expect(events).toEqual([true, false]);
    await Promise.resolve();
    expect(mocks.networkImported).not.toHaveBeenCalled();
  });

  it("relays app resume when the App plugin is available", async () => {
    mocks.available = ["App"];
    const source = createNetworkSource();
    const resumed = vi.fn();
    source.onResume(resumed);
    await vi.waitFor(() => expect(mocks.resumeListener).not.toBeNull());
    mocks.resumeListener?.();
    expect(resumed).toHaveBeenCalledOnce();
  });
});

describe("sync engine on reconnect", () => {
  const engines: SyncEngine[] = [];
  afterEach(async () => {
    await Promise.all(engines.splice(0).map((engine) => engine.stop()));
  });

  function fakeNetwork(initial: boolean) {
    let online = initial;
    const listeners = new Set<(online: boolean) => void>();
    const resume = new Set<() => void>();
    const source: NetworkSource = {
      isOnline: () => online,
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      onResume: (listener) => {
        resume.add(listener);
        return () => resume.delete(listener);
      },
    };
    return {
      source,
      set(next: boolean) {
        online = next;
        for (const listener of listeners) listener(next);
      },
      resume: () => resume.forEach((listener) => listener()),
      listenerCount: () => listeners.size + resume.size,
    };
  }

  function makeEngine(remote: FakeRemote, network: NetworkSource) {
    vi.unstubAllGlobals();
    const engine = createSyncEngine({
      userId: randomUUID(),
      supabase: remote.client(),
      offlineEnabled: false,
      persistOfflineFlag: false,
      realtime: false,
      backoffBaseMs: 5,
      backoffMaxMs: 20,
      debounceMs: 5,
      wakeThrottleMs: 0,
      network,
    });
    engines.push(engine);
    return engine;
  }

  it("flushes queued changes as soon as the connection returns", async () => {
    const remote = new FakeRemote();
    const network = fakeNetwork(false);
    const engine = makeEngine(remote, network.source);
    engine.start();
    await engine.enqueue({ id: "doc", collection: "documents", envelope: makeEnvelope() });
    await vi.waitFor(() => expect(engine.status.state).toBe("offline"));
    expect(remote.calls.rpc).toBe(0);

    network.set(true);
    await vi.waitFor(() => expect(remote.rows.get("doc")).toBeDefined());
    await vi.waitFor(() => expect(engine.status).toMatchObject({ state: "idle", pending: 0 }));

    network.set(false);
    expect(engine.status.state).toBe("offline");
    await engine.stop();
    expect(network.listenerCount()).toBe(0);
  });

  it("syncs when the app resumes", async () => {
    const remote = new FakeRemote();
    const network = fakeNetwork(true);
    const engine = makeEngine(remote, network.source);
    engine.start();
    await vi.waitFor(() => expect(engine.status.state).toBe("idle"));
    const before = remote.calls.rpc + remote.calls.select;
    network.resume();
    await vi.waitFor(() => expect(remote.calls.rpc + remote.calls.select).toBeGreaterThan(before));
  });
});
