import { readFileSync } from "node:fs";
import vm from "node:vm";
import { SW_FILE } from "./sw-source";

export const ORIGIN = "https://vault.example";

type Listener = (event: unknown) => void;

export type FakeRequest = {
  url: string;
  method: string;
  mode: string;
  destination: string;
  headers: Headers;
};

export function navRequest(path: string, init: Partial<Omit<FakeRequest, "headers">> & { headers?: Record<string, string> } = {}): FakeRequest {
  return {
    url: new URL(path, ORIGIN).href,
    method: init.method ?? "GET",
    mode: init.mode ?? "navigate",
    destination: init.destination ?? "document",
    headers: new Headers(init.headers ?? {}),
  };
}

export function assetRequest(path: string, headers: Record<string, string> = {}): FakeRequest {
  return { url: new URL(path, ORIGIN).href, method: "GET", mode: "no-cors", destination: "script", headers: new Headers(headers) };
}

export function makeResponse(
  body: string,
  init: { status?: number; headers?: Record<string, string>; type?: string; redirected?: boolean } = {},
): Response {
  const response = new Response(init.status === 204 ? null : body, { status: init.status ?? 200, headers: init.headers ?? {} });
  Object.defineProperty(response, "type", { value: init.type ?? "basic" });
  Object.defineProperty(response, "redirected", { value: init.redirected ?? false });
  const clone = response.clone.bind(response);
  Object.defineProperty(response, "clone", {
    value: () => {
      const copy = clone();
      Object.defineProperty(copy, "type", { value: init.type ?? "basic" });
      Object.defineProperty(copy, "redirected", { value: init.redirected ?? false });
      return copy;
    },
  });
  return response;
}

export const html = (body = "<html>shell</html>", headers: Record<string, string> = {}) =>
  makeResponse(body, { headers: { "content-type": "text/html; charset=utf-8", ...headers } });

function keyOf(input: unknown): string {
  if (typeof input === "string") return input;
  if (input && typeof input === "object" && "url" in input) return String((input as { url: string }).url);
  throw new Error("bad cache key");
}

class FakeCache {
  entries = new Map<string, Response>();
  async match(input: unknown) {
    const hit = this.entries.get(keyOf(input));
    return hit ? hit.clone() : undefined;
  }
  async put(input: unknown, response: Response) {
    this.entries.set(keyOf(input), response);
  }
  async delete(input: unknown) {
    return this.entries.delete(keyOf(input));
  }
  async keys() {
    return [...this.entries.keys()].map((url) => ({ url }));
  }
}

export class FakeCacheStorage {
  stores = new Map<string, FakeCache>();
  async open(name: string) {
    let cache = this.stores.get(name);
    if (!cache) {
      cache = new FakeCache();
      this.stores.set(name, cache);
    }
    return cache;
  }
  async keys() {
    return [...this.stores.keys()];
  }
  async delete(name: string) {
    return this.stores.delete(name);
  }
  async has(name: string) {
    return this.stores.has(name);
  }
}

export type FetchHandler = (input: unknown, init?: RequestInit) => Promise<Response>;

export function loadServiceWorker(fetchImpl: FetchHandler) {
  const listeners = new Map<string, Listener[]>();
  const caches = new FakeCacheStorage();
  const calls: string[] = [];
  const state = { skipWaiting: 0, claimed: 0, preloadEnabled: 0 };
  const self = {
    location: new URL(ORIGIN + "/sw.js"),
    addEventListener(type: string, fn: Listener) {
      listeners.set(type, [...(listeners.get(type) ?? []), fn]);
    },
    registration: {
      navigationPreload: {
        enable: async () => {
          state.preloadEnabled += 1;
        },
      },
    },
    clients: {
      claim: async () => {
        state.claimed += 1;
      },
    },
    skipWaiting: async () => {
      state.skipWaiting += 1;
    },
  };
  const trackedFetch: FetchHandler = (input, init) => {
    calls.push(keyOf(input));
    return fetchImpl(input, init);
  };
  const context = vm.createContext({ self, caches, fetch: trackedFetch, Response, Headers, URL, Promise, Array, Set, console, crypto, setTimeout, clearTimeout });
  vm.runInContext(readFileSync(SW_FILE, "utf8"), context, { filename: "sw.js" });

  function dispatch(type: string, extra: Record<string, unknown>) {
    const pending: Promise<unknown>[] = [];
    let responded: Promise<Response> | undefined;
    const event = {
      ...extra,
      waitUntil(promise: Promise<unknown>) {
        pending.push(Promise.resolve(promise));
      },
      respondWith(promise: Promise<Response>) {
        responded = Promise.resolve(promise);
      },
    };
    for (const fn of listeners.get(type) ?? []) fn(event);
    return {
      responded,
      async settled() {
        const response = responded ? await responded : undefined;
        for (let index = 0; index < pending.length; index += 1) await pending[index];
        return response;
      },
    };
  }

  return {
    caches,
    calls,
    state,
    fetch(request: FakeRequest, extra: Record<string, unknown> = {}) {
      return dispatch("fetch", { request, ...extra });
    },
    install() {
      return dispatch("install", {}).settled();
    },
    activate() {
      return dispatch("activate", {}).settled();
    },
    message(data: unknown, source?: { id: string }) {
      const replies: unknown[] = [];
      const port = { postMessage: (message: unknown) => replies.push(message) };
      const result = dispatch("message", { data, ports: [port], source });
      return result.settled().then(() => replies);
    },
  };
}
