const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

const origin = "https://巡回点検.example";
const cacheName = "facility-patrol-check-v1";
const projectPath = path.resolve(__dirname, "..");
const source = readFileSync(path.join(projectPath, "public/sw.js"), "utf8");
const routes = ["/", "/rounds", "/rounds/new", "/points", "/backup", "/about"];
const iconPaths = ["/icon.svg", "/apple-icon.png", "/pwa-192.png", "/pwa-512.png"];

function routeAsset(route) {
  return "/_next/static/chunks/" + (route.slice(1).replaceAll("/", "-") || "home") + ".js";
}

function htmlResponse(html, status = 200) {
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

function setupWorker() {
  const handlers = new Map();
  const cacheContents = new Map();
  const requests = [];
  const lifecycle = { skipped: 0, claimed: 0 };
  const requestPath = (input) => {
    const url = new URL(typeof input === "string" ? input : input.url, origin);
    return url.pathname + url.search;
  };

  const network = new Map();
  network.set("/manifest.webmanifest", new Response("{}"));
  for (const iconPath of iconPaths) network.set(iconPath, new Response("icon"));
  network.set("/icon.svg?version=1&size=128", new Response("icon with metadata query"));
  network.set("/_next/static/chunks/shared~core.js", new Response("shared JavaScript"));
  network.set("/_next/static/chunks/flight-a.js", new Response("Flight JavaScript"));
  network.set("/_next/static/chunks/flight-b.js", new Response("Flight JavaScript"));
  network.set("/_next/static/media/local.woff2", new Response("local font"));
  network.set("/_next/static/chunks/layout.css", new Response("body {}"));
  network.set(
    "/_next/static/chunks/core.css",
    new Response(
      '@import "./layout.css"; @font-face { src: url(../media/local.woff2) } '.concat(
        'body { background-image: url("https://outside.example/bg.png") }',
      ),
      { headers: { "Content-Type": "text/css" } },
    ),
  );
  for (const route of routes) {
    const chunk = routeAsset(route);
    network.set(chunk, new Response("route JavaScript"));
    const flight = JSON.stringify(
      'I["static/chunks/flight-a.js","/_next/static/chunks/flight-b.js","https://outside.example/_next/static/chunks/no.js"]',
    );
    network.set(
      route,
      htmlResponse(
        '<link rel="stylesheet" href="/_next/static/chunks/core.css">' +
          '<link rel="icon" href="/icon.svg?version=1&amp;size=128">' +
          '<script src="/_next/static/chunks/shared~core.js"></script>' +
          '<script src="https://outside.example/_next/static/chunks/remote.js"></script>' +
          '<script src="' +
          chunk +
          '"></script>' +
          "<script>self.__next_f.push([1," +
          flight +
          "])</script>" +
          "<main>" +
          route +
          "</main>",
      ),
    );
  }

  let offline = false;
  vm.runInNewContext(source, {
    URL,
    Response,
    self: {
      location: { origin: new URL(origin).origin },
      addEventListener: (type, handler) => handlers.set(type, handler),
      skipWaiting: async () => lifecycle.skipped++,
      clients: { claim: async () => lifecycle.claimed++ },
    },
    fetch: async (input, options) => {
      const requestedPath = requestPath(input);
      requests.push([requestedPath, options]);
      if (offline) throw new Error("Offline");
      return network.get(requestedPath)?.clone() ?? new Response("missing", { status: 404 });
    },
    caches: {
      open: async (name) => {
        if (!cacheContents.has(name)) cacheContents.set(name, new Map());
        const entries = cacheContents.get(name);
        return {
          match: async (key, options) => {
            const requestedPath = requestPath(key);
            if (!options?.ignoreSearch) return entries.get(requestedPath)?.clone();
            const basePath = requestedPath.split("?")[0];
            const matches = [...entries.keys()].find(
              (address) => address.split("?")[0] === basePath,
            );
            return entries.get(matches)?.clone();
          },
          put: async (key, value) => entries.set(requestPath(key), value.clone()),
        };
      },
      keys: async () => [...cacheContents.keys()],
      delete: async (name) => cacheContents.delete(name),
    },
  });

  function trigger(type) {
    let result;
    handlers.get(type)({
      waitUntil(promise) {
        result = promise;
      },
    });
    return result;
  }

  function intercept(url, mode = "navigate", method = "GET") {
    let result;
    handlers.get("fetch")({
      request: { url: new URL(url, origin).href, mode, method },
      respondWith(promise) {
        result = promise;
      },
    });
    return result;
  }

  return {
    lifecycle,
    network,
    requests,
    cacheContents,
    cached: () => cacheContents.get(cacheName),
    install: () => trigger("install"),
    activate: () => trigger("activate"),
    goOffline: () => {
      offline = true;
    },
    intercept,
  };
}

async function installedWorker() {
  const worker = setupWorker();
  await worker.install();
  return worker;
}

exports.load = function load() {
  for (const route of routes) {
    test("Service Worker precaches the document and route script for " + route, async () => {
      const worker = await installedWorker();
      assert.ok(worker.cached().has(route));
      assert.ok(worker.cached().has(routeAsset(route)));
    });
  }

  test("Service Worker requests full HTML during installation", async () => {
    const worker = await installedWorker();
    for (const route of routes) {
      const [, options] = worker.requests.find(([url]) => url === route);
      assert.equal(options.headers.Accept, "text/html");
      assert.equal(options.cache, "reload");
    }
  });

  test("Service Worker downloads shared chunks only once", async () => {
    const worker = await installedWorker();
    assert.equal(
      worker.requests.filter(([url]) => url === "/_next/static/chunks/shared~core.js").length,
      1,
    );
  });

  test("Service Worker detects Flight chunks with or without a Next.js URL prefix", async () => {
    const worker = await installedWorker();
    assert.ok(worker.cached().has("/_next/static/chunks/flight-a.js"));
    assert.ok(worker.cached().has("/_next/static/chunks/flight-b.js"));
  });

  test("Service Worker precaches CSS imports and relative stylesheet assets", async () => {
    const worker = await installedWorker();
    assert.ok(worker.cached().has("/_next/static/chunks/layout.css"));
    assert.ok(worker.cached().has("/_next/static/media/local.woff2"));
  });

  test("Service Worker leaves cross-origin references out of the shell", async () => {
    const worker = await installedWorker();
    const downloaded = worker.requests.map(([url]) => url);
    assert.ok(!downloaded.some((url) => /(?:remote\.js|no\.js|bg\.png)/.test(url)));
  });

  test("Service Worker caches the manifest, icons, and decoded HTML query parameters", async () => {
    const worker = await installedWorker();
    for (const url of [...iconPaths, "/manifest.webmanifest", "/icon.svg?version=1&size=128"]) {
      assert.ok(worker.cached().has(url));
    }
  });

  test("App PNG icons use their declared dimensions", () => {
    for (const [filename, size] of [
      ["public/pwa-192.png", 192],
      ["public/pwa-512.png", 512],
      ["src/app/apple-icon.png", 180],
    ]) {
      const png = readFileSync(path.join(projectPath, filename));
      assert.equal(png.toString("ascii", 12, 16), "IHDR");
      assert.equal(png.readUInt32BE(16), size);
      assert.equal(png.readUInt32BE(20), size);
    }
  });

  test("Service Worker skips waiting only after a successful install", async () => {
    const worker = await installedWorker();
    assert.equal(worker.lifecycle.skipped, 1);
  });

  test("Service Worker rejects an install missing a route chunk", async () => {
    const worker = setupWorker();
    worker.network.delete(routeAsset("/points"));
    await assert.rejects(worker.install(), /points\.js/);
    assert.equal(worker.lifecycle.skipped, 0);
  });

  test("Service Worker rejects component payloads in place of HTML shells", async () => {
    const worker = setupWorker();
    worker.network.set(
      "/rounds",
      new Response("Flight", {
        headers: { "Content-Type": "text/x-component" },
      }),
    );
    await assert.rejects(worker.install(), /\/rounds/);
  });

  test("Service Worker uses the editor shell for an unvisited offline round", async () => {
    const worker = await installedWorker();
    worker.goOffline();
    const result = await worker.intercept("/rounds/record-never-opened?from=history");
    assert.match(await result.text(), /<main>\/rounds\/new<\/main>/);
  });

  test("Service Worker uses the family shell for an unvisited offline points URL", async () => {
    const worker = await installedWorker();
    worker.goOffline();
    const result = await worker.intercept("/points/office-floor-2");
    assert.match(await result.text(), /<main>\/points<\/main>/);
  });

  test("Service Worker recognizes offline indexes with a trailing slash and query", async () => {
    const worker = await installedWorker();
    worker.goOffline();
    const result = await worker.intercept("/rounds/?date=2026-02-28");
    assert.match(await result.text(), /<main>\/rounds<\/main>/);
  });

  test("Service Worker responds with an offline message for an unknown URL", async () => {
    const worker = await installedWorker();
    worker.goOffline();
    const result = await worker.intercept("/other");
    assert.equal(result.status, 503);
    assert.match(await result.text(), /オフライン/);
  });

  test("Service Worker serves its precached route chunks offline", async () => {
    const worker = await installedWorker();
    worker.goOffline();
    const result = await worker.intercept(routeAsset("/rounds/new"), "same-origin");
    assert.equal(await result.text(), "route JavaScript");
  });

  test("Service Worker serves a fingerprinted chunk with Next.js deployment parameters offline", async () => {
    const worker = await installedWorker();
    worker.goOffline();
    const result = await worker.intercept(routeAsset("/points") + "?dpl=deployment", "same-origin");
    assert.equal(await result.text(), "route JavaScript");
  });

  test("Service Worker caches subsequently fetched static chunks", async () => {
    const worker = await installedWorker();
    const asset = "/_next/static/chunks/fresh.js";
    worker.network.set(asset, new Response("loaded dynamically"));
    await worker.intercept(asset, "same-origin");
    worker.goOffline();
    const result = await worker.intercept(asset, "same-origin");
    assert.equal(await result.text(), "loaded dynamically");
  });

  test("Service Worker refreshes a shell from a successful online visit", async () => {
    const worker = await installedWorker();
    worker.network.set("/points", htmlResponse("<main>new points screen</main>"));
    await worker.intercept("/points");
    worker.goOffline();
    const result = await worker.intercept("/points");
    assert.match(await result.text(), /new points screen/);
  });

  test("Service Worker preserves online 404s", async () => {
    const worker = await installedWorker();
    const result = await worker.intercept("/rounds/not-real");
    assert.equal(result.status, 404);
  });

  test("Service Worker falls back to its shell when the server returns 503", async () => {
    const worker = await installedWorker();
    worker.network.set("/backup", htmlResponse("temporarily down", 503));
    const result = await worker.intercept("/backup");
    assert.match(await result.text(), /<main>\/backup<\/main>/);
  });

  test("Service Worker leaves cross-origin requests, writes, and RSC fetches to the network", async () => {
    const worker = await installedWorker();
    assert.equal(worker.intercept("https://elsewhere.example/points"), undefined);
    assert.equal(worker.intercept("/rounds", "navigate", "POST"), undefined);
    assert.equal(worker.intercept("/rounds?_rsc=123", "same-origin"), undefined);
  });

  test("Service Worker activates its own cache without removing other apps' caches", async () => {
    const worker = await installedWorker();
    worker.cacheContents.set("facility-patrol-check-older", new Map());
    worker.cacheContents.set("different-app-v1", new Map());
    await worker.activate();
    assert.ok(worker.cacheContents.has(cacheName));
    assert.ok(worker.cacheContents.has("different-app-v1"));
    assert.ok(!worker.cacheContents.has("facility-patrol-check-older"));
    assert.equal(worker.lifecycle.claimed, 1);
  });
};
