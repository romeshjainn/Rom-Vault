import { afterEach, describe, expect, it, vi } from "vitest";
import { NAVIGATION_TIMEOUT_MS, PAYLOAD_CACHE, SHELL_CACHE, STATIC_CACHE } from "@/lib/pwa/sw-rules";
import { assetRequest, html, loadServiceWorker, makeResponse, navRequest, ORIGIN } from "./sw-harness";

const offline = async (): Promise<Response> => {
  throw new TypeError("Failed to fetch");
};

describe("service worker", () => {
  it("serves navigations network-first and caches 200 html by path", async () => {
    const sw = loadServiceWorker(async () => html("<html>docs v1</html>"));
    await sw.caches.open(SHELL_CACHE);
    const response = await sw.fetch(navRequest("/documents?q=1")).settled();
    expect(await response!.text()).toBe("<html>docs v1</html>");
    const cache = sw.caches.stores.get(SHELL_CACHE)!;
    expect([...cache.entries.keys()]).toEqual([ORIGIN + "/documents"]);
  });

  it("falls back to the cached shell when the network fails", async () => {
    let online = true;
    const sw = loadServiceWorker(async () => {
      if (!online) throw new TypeError("offline");
      return html("<html>passwords</html>");
    });
    await sw.caches.open(SHELL_CACHE);
    await sw.fetch(navRequest("/passwords")).settled();
    online = false;
    const response = await sw.fetch(navRequest("/passwords")).settled();
    expect(response!.status).toBe(200);
    expect(await response!.text()).toBe("<html>passwords</html>");
  });

  describe("on a slow connection", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it("serves the saved shell after the timeout and refreshes it when the network answers", async () => {
      vi.useFakeTimers();
      let release: (response: Response) => void = () => undefined;
      let slow = false;
      const sw = loadServiceWorker(async () => {
        if (!slow) return html("<html>cards v1</html>");
        return new Promise<Response>((resolve) => {
          release = resolve;
        });
      });
      await sw.caches.open(SHELL_CACHE);
      await sw.fetch(navRequest("/credit-cards")).settled();
      slow = true;
      const pending = sw.fetch(navRequest("/credit-cards"));
      await vi.advanceTimersByTimeAsync(NAVIGATION_TIMEOUT_MS);
      expect(await (await pending.responded)!.text()).toBe("<html>cards v1</html>");
      release(html("<html>cards v2</html>"));
      await pending.settled();
      const cached = await sw.caches.stores.get(SHELL_CACHE)!.match(ORIGIN + "/credit-cards");
      expect(await cached!.text()).toBe("<html>cards v2</html>");
    });

    it("prefers the network when it answers before the timeout", async () => {
      vi.useFakeTimers();
      let version = 1;
      const sw = loadServiceWorker(async () => html(`<html>notes v${version}</html>`));
      await sw.caches.open(SHELL_CACHE);
      await sw.fetch(navRequest("/notes")).settled();
      version = 2;
      const response = await sw.fetch(navRequest("/notes")).settled();
      expect(await response!.text()).toBe("<html>notes v2</html>");
    });

    it("waits for the network when nothing is saved", async () => {
      vi.useFakeTimers();
      let release: (response: Response) => void = () => undefined;
      const sw = loadServiceWorker(
        () =>
          new Promise<Response>((resolve) => {
            release = resolve;
          }),
      );
      const pending = sw.fetch(navRequest("/vehicle"));
      let done = false;
      void pending.responded!.then(() => {
        done = true;
      });
      await vi.advanceTimersByTimeAsync(NAVIGATION_TIMEOUT_MS * 2);
      expect(done).toBe(false);
      release(html("<html>vehicle</html>"));
      expect(await (await pending.settled())!.text()).toBe("<html>vehicle</html>");
    });
  });

  it("returns the offline page for uncached navigations while offline", async () => {
    const sw = loadServiceWorker(offline);
    const response = await sw.fetch(navRequest("/vehicle")).settled();
    expect(response!.status).toBe(503);
    expect(response!.headers.get("cache-control")).toBe("no-store");
    expect(response!.headers.get("content-security-policy")).toContain("default-src 'none'");
    const body = await response!.text();
    expect(body).toContain("You're offline");
    expect(body).toContain('href="/vehicle"');
  });

  it("does not cache no-store, private, redirected or error navigations", async () => {
    const responses = [
      html("a", { "cache-control": "private, no-cache, no-store, must-revalidate, max-age=0" }),
      html("b", { "cache-control": "private" }),
      makeResponse("c", { headers: { "content-type": "text/html" }, redirected: true }),
      makeResponse("d", { status: 500, headers: { "content-type": "text/html" } }),
    ];
    const sw = loadServiceWorker(async () => responses.shift()!);
    await sw.caches.open(SHELL_CACHE);
    for (const path of ["/a", "/b", "/c", "/d"]) await sw.fetch(navRequest(path)).settled();
    expect(sw.caches.stores.get(SHELL_CACHE)?.entries.size ?? 0).toBe(0);
  });

  it("caches a partially prerendered shell but not one carrying a session refresh", async () => {
    const responses = [
      html("<html>ppr</html>", { "cache-control": "private, no-cache, no-store, max-age=0, must-revalidate" }),
      html("<html>refreshed</html>", {
        "cache-control": "private, no-cache, no-store, max-age=0, must-revalidate",
        expires: "0",
        pragma: "no-cache",
      }),
    ];
    const sw = loadServiceWorker(async () => responses.shift()!);
    await sw.caches.open(SHELL_CACHE);
    await sw.fetch(navRequest("/documents")).settled();
    await sw.fetch(navRequest("/passwords")).settled();
    expect([...sw.caches.stores.get(SHELL_CACHE)!.entries.keys()]).toEqual([ORIGIN + "/documents"]);
  });

  it("passes page transitions through untouched and never stores them", async () => {
    const payload = html("rsc", { "content-type": "text/x-component", "x-vault-build": "build-1" });
    const sw = loadServiceWorker(async () => payload);
    const response = await sw.fetch(navRequest("/documents", { mode: "cors", destination: "", headers: { rsc: "1" } }), { clientId: "a" }).settled();
    expect(response).toBe(payload);
    expect(await sw.caches.keys()).toEqual([]);
  });

  it("serves saved page transitions offline only while offline access is on", async () => {
    let online = true;
    const sw = loadServiceWorker(async (input) => {
      if (!online) throw new TypeError("Failed to fetch");
      const url = String(input);
      return url.endsWith("?_rsc") ? html("payload", { "content-type": "text/x-component" }) : html();
    });
    await sw.message({ type: "WARM_URLS", urls: ["/documents"] });
    online = false;
    const go = () => sw.fetch(navRequest("/documents?_rsc=abc", { mode: "cors", destination: "", headers: { rsc: "1" } }), { clientId: "a" }).settled();
    expect(await (await go())!.text()).toBe("payload");
    await sw.caches.delete(SHELL_CACHE);
    await expect(go()).rejects.toThrow("Failed to fetch");
  });

  it("never intercepts api, share, prefetch, server action or cross-origin requests", () => {
    const sw = loadServiceWorker(async () => html());
    const requests = [
      navRequest("/api/shares", { mode: "cors", destination: "" }),
      navRequest("/s/token"),
      navRequest("/documents", { headers: { rsc: "1", "next-router-prefetch": "1" } }),
      navRequest("/documents", { headers: { rsc: "1", "next-action": "x" } }),
      navRequest("/api/shares", { mode: "cors", destination: "", headers: { rsc: "1" } }),
      navRequest("/", { method: "POST" }),
      { ...navRequest("/"), url: "https://project.supabase.co/rest/v1/vault_items" },
    ];
    for (const request of requests) expect(sw.fetch(request).responded).toBeUndefined();
    expect(sw.calls).toEqual([]);
  });

  it("never stores pages until offline access creates the shell cache", async () => {
    const sw = loadServiceWorker(async () => html());
    await sw.install();
    expect(sw.calls).toEqual([]);
    await sw.fetch(navRequest("/documents")).settled();
    expect(sw.caches.stores.has(SHELL_CACHE)).toBe(false);
    await sw.message({ type: "WARM_URLS", urls: ["/"] });
    await sw.fetch(navRequest("/documents")).settled();
    expect([...sw.caches.stores.get(SHELL_CACHE)!.entries.keys()]).toEqual([ORIGIN + "/", ORIGIN + "/documents"]);
    await sw.caches.delete(SHELL_CACHE);
    await sw.fetch(navRequest("/documents")).settled();
    expect(sw.caches.stores.has(SHELL_CACHE)).toBe(false);
  });

  it("keeps the offline opt-in across a cache version change", async () => {
    const sw = loadServiceWorker(async () => html());
    await sw.caches.open("vault-shell-v0");
    await sw.install();
    expect(sw.caches.stores.get(SHELL_CACHE)!.entries.has(ORIGIN + "/")).toBe(true);
  });

  it("falls back to the offline page for login without ever caching it", async () => {
    let online = true;
    const sw = loadServiceWorker(async () => {
      if (!online) throw new TypeError("offline");
      return html("<html>login</html>");
    });
    await sw.caches.open(SHELL_CACHE);
    expect(await (await sw.fetch(navRequest("/login?next=%2F")).settled())!.text()).toBe("<html>login</html>");
    online = false;
    const response = await sw.fetch(navRequest("/login")).settled();
    expect(response!.status).toBe(503);
    expect(await response!.text()).toContain("You're offline");
    expect(sw.caches.stores.get(SHELL_CACHE)!.entries.size).toBe(0);
  });

  it("uses a preload response when the browser provides one", async () => {
    const sw = loadServiceWorker(offline);
    await sw.caches.open(SHELL_CACHE);
    const response = await sw.fetch(navRequest("/notes"), { preloadResponse: Promise.resolve(html("<html>preloaded</html>")) }).settled();
    expect(await response!.text()).toBe("<html>preloaded</html>");
    expect(sw.caches.stores.get(SHELL_CACHE)!.entries.has(ORIGIN + "/notes")).toBe(true);
  });

  it("never refetches a cached content-hashed asset", async () => {
    let requests = 0;
    const sw = loadServiceWorker(async () => {
      requests++;
      return makeResponse("chunk", { headers: { "content-type": "text/javascript" } });
    });
    await sw.fetch(assetRequest("/_next/static/chunks/a.js")).settled();
    expect(await (await sw.fetch(assetRequest("/_next/static/chunks/a.js")).settled())!.text()).toBe("chunk");
    expect(requests).toBe(1);
  });

  it("serves other static assets stale-while-revalidate", async () => {
    let version = 1;
    const sw = loadServiceWorker(async () => makeResponse(`asset v${version}`, { headers: { "content-type": "text/javascript" } }));
    const first = await sw.fetch(assetRequest("/icons/a.png")).settled();
    expect(await first!.text()).toBe("asset v1");
    version = 2;
    const second = await sw.fetch(assetRequest("/icons/a.png")).settled();
    expect(await second!.text()).toBe("asset v1");
    const cached = await sw.caches.stores.get(STATIC_CACHE)!.match(ORIGIN + "/icons/a.png");
    expect(await cached!.text()).toBe("asset v2");
  });

  it("serves cached static assets offline and errors when uncached", async () => {
    let online = true;
    const sw = loadServiceWorker(async () => {
      if (!online) throw new TypeError("offline");
      return makeResponse("css");
    });
    await sw.fetch(assetRequest("/_next/static/css/app.css")).settled();
    online = false;
    expect(await (await sw.fetch(assetRequest("/_next/static/css/app.css")).settled())!.text()).toBe("css");
    const missing = await sw.fetch(assetRequest("/_next/static/css/other.css")).settled();
    expect(missing!.type).toBe("error");
  });

  it("does not cache opaque or failed static responses", async () => {
    const responses = [makeResponse("", { status: 404 }), makeResponse("x", { type: "opaque" })];
    const sw = loadServiceWorker(async () => responses.shift()!);
    await sw.fetch(assetRequest("/_next/static/a.js")).settled();
    await sw.fetch(assetRequest("/_next/static/b.js")).settled();
    expect(sw.caches.stores.get(STATIC_CACHE)!.entries.size).toBe(0);
  });

  it("warms the overview on install but skips a login redirect", async () => {
    const signedIn = loadServiceWorker(async () => html("<html>overview</html>"));
    await signedIn.caches.open(SHELL_CACHE);
    await signedIn.install();
    expect(signedIn.caches.stores.get(SHELL_CACHE)!.entries.has(ORIGIN + "/")).toBe(true);
    expect(signedIn.state.skipWaiting).toBe(0);

    const signedOut = loadServiceWorker(async () => makeResponse("<html>login</html>", { headers: { "content-type": "text/html" }, redirected: true }));
    await signedOut.caches.open(SHELL_CACHE);
    await signedOut.install();
    expect(signedOut.caches.stores.get(SHELL_CACHE)?.entries.size ?? 0).toBe(0);
  });

  it("deletes obsolete vault caches on activate and claims clients", async () => {
    const sw = loadServiceWorker(async () => html());
    await sw.caches.open("vault-shell-v0");
    await sw.caches.open("someone-else");
    await sw.caches.open(STATIC_CACHE);
    await sw.activate();
    expect(await sw.caches.keys()).toEqual(["someone-else", STATIC_CACHE]);
    expect(sw.state.claimed).toBe(1);
    expect(sw.state.preloadEnabled).toBe(1);
  });

  it("handles update, warm, clear and version messages", async () => {
    const sw = loadServiceWorker(async () => html());
    await sw.message({ type: "SKIP_WAITING" });
    expect(sw.state.skipWaiting).toBe(1);

    const warmed = await sw.message({ type: "WARM_URLS", urls: ["/documents", "/api/shares", "https://evil.example/", "/documents"] });
    expect(warmed).toEqual([{ type: "WARMED", saved: 1, failed: 0 }]);
    expect(sw.calls).toEqual([ORIGIN + "/documents", ORIGIN + "/documents?_rsc"]);

    await sw.caches.open(STATIC_CACHE);
    await sw.caches.open("other");
    expect(await sw.message({ type: "CLEAR_CACHES" })).toEqual([{ type: "CLEARED" }]);
    expect(await sw.caches.keys()).toEqual(["other"]);

    expect(await sw.message({ type: "GET_VERSION" })).toEqual([{ type: "VERSION", version: "v1" }]);
    expect(await sw.message("SKIP_WAITING")).toEqual([]);
    expect(await sw.message({ type: "WARM_URLS", urls: "nope" })).toEqual([]);
  });

  it("keeps warming past failures, retries each failed page once and reports the outcome", async () => {
    const attempts = new Map<string, number>();
    const sw = loadServiceWorker(async (input) => {
      const url = String(input);
      const count = (attempts.get(url) ?? 0) + 1;
      attempts.set(url, count);
      if (url === ORIGIN + "/documents" && count === 1) throw new TypeError("Failed to fetch");
      if (url === ORIGIN + "/passwords") throw new TypeError("Failed to fetch");
      if (url === ORIGIN + "/notes") return makeResponse("", { status: 503, headers: { "content-type": "text/html" } });
      return html();
    });
    const replies = await sw.message({ type: "WARM_URLS", urls: ["/documents", "/passwords", "/notes", "/vehicle"] });
    expect(replies).toEqual([{ type: "WARMED", saved: 2, failed: 2 }]);
    expect(attempts.get(ORIGIN + "/documents")).toBe(2);
    expect(attempts.get(ORIGIN + "/passwords")).toBe(2);
    expect(attempts.get(ORIGIN + "/notes")).toBe(2);
    expect([...sw.caches.stores.get(SHELL_CACHE)!.entries.keys()]).toEqual([ORIGIN + "/documents", ORIGIN + "/vehicle"]);
  });

  it("refetches a page refused for a session refresh once and saves the refreshed copy", async () => {
    const refreshed = { "cache-control": "private, no-cache, no-store, max-age=0, must-revalidate", expires: "0", pragma: "no-cache" };
    let refreshes = 1;
    const sw = loadServiceWorker(async (input) => {
      if (String(input).endsWith("?_rsc")) return html("payload", { "content-type": "text/x-component" });
      if (refreshes > 0) {
        refreshes -= 1;
        return html("<html>refreshing</html>", refreshed);
      }
      return html("<html>documents</html>");
    });
    expect(await sw.message({ type: "WARM_URLS", urls: ["/documents"] })).toEqual([{ type: "WARMED", saved: 1, failed: 0 }]);
    expect(sw.calls).toEqual([ORIGIN + "/documents", ORIGIN + "/documents", ORIGIN + "/documents?_rsc"]);
    expect(await (await sw.caches.stores.get(SHELL_CACHE)!.match(ORIGIN + "/documents"))!.text()).toBe("<html>documents</html>");

    refreshes = 2;
    expect(await sw.message({ type: "WARM_URLS", urls: ["/passwords"] })).toEqual([{ type: "WARMED", saved: 0, failed: 1 }]);
    expect(sw.caches.stores.get(SHELL_CACHE)!.entries.has(ORIGIN + "/passwords")).toBe(false);
  });

  it("skips a signed-out redirect while warming without retrying or reporting a failure", async () => {
    const sw = loadServiceWorker(async () =>
      makeResponse("<html>login</html>", { headers: { "content-type": "text/html", pragma: "no-cache" }, redirected: true }),
    );
    expect(await sw.message({ type: "WARM_URLS", urls: ["/documents"] })).toEqual([{ type: "WARMED", saved: 0, failed: 0 }]);
    expect(sw.calls).toEqual([ORIGIN + "/documents"]);
  });

  it("counts pages left unwarmed when offline access is turned off mid-warm as failed", async () => {
    const sw = loadServiceWorker(async (input) => {
      if (String(input) === ORIGIN + "/documents?_rsc") await sw.caches.delete(SHELL_CACHE);
      return html();
    });
    expect(await sw.message({ type: "WARM_URLS", urls: ["/documents", "/passwords", "/notes"] })).toEqual([
      { type: "WARMED", saved: 1, failed: 2 },
    ]);
  });

  it("lets an unsaved page transition fail offline so the full navigation falls back to the saved shell", async () => {
    let online = true;
    const sw = loadServiceWorker(async () => {
      if (!online) throw new TypeError("Failed to fetch");
      return html("<html>documents</html>");
    });
    await sw.message({ type: "WARM_URLS", urls: ["/documents"] });
    expect(sw.caches.stores.get(PAYLOAD_CACHE)?.entries.size ?? 0).toBe(0);
    online = false;
    const transition = sw.fetch(navRequest("/documents?_rsc=abc", { mode: "cors", destination: "", headers: { rsc: "1" } }), { clientId: "a" });
    await expect(transition.settled()).rejects.toThrow("Failed to fetch");
    const response = await sw.fetch(navRequest("/documents")).settled();
    expect(response!.status).toBe(200);
    expect(await response!.text()).toBe("<html>documents</html>");
  });

  it("caps the shell cache size", async () => {
    const sw = loadServiceWorker(async () => html());
    await sw.caches.open(SHELL_CACHE);
    for (let index = 0; index < 45; index += 1) await sw.fetch(navRequest(`/documents/${index}`)).settled();
    const keys = [...sw.caches.stores.get(SHELL_CACHE)!.entries.keys()];
    expect(keys).toHaveLength(40);
    expect(keys[0]).toBe(ORIGIN + "/documents/5");
  });
});
