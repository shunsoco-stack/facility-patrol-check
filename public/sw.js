const CACHE_PREFIX = "facility-patrol-check-";
const CACHE_NAME = CACHE_PREFIX + "v1";
const ORIGIN = self.location.origin;
const PAGES = ["/", "/rounds", "/rounds/new", "/points", "/backup", "/about"];
const APP_ASSETS = [
  "/manifest.webmanifest",
  "/icon.svg",
  "/apple-icon.png",
  "/pwa-192.png",
  "/pwa-512.png",
];

function isAppAsset(url) {
  return (
    url.origin === ORIGIN &&
    (url.pathname.startsWith("/_next/static/") || APP_ASSETS.includes(url.pathname))
  );
}

function assetAddress(reference, baseAddress) {
  try {
    const url = new URL(reference.replaceAll("&amp;", "&"), baseAddress);
    return isAppAsset(url) ? url.pathname + url.search : null;
  } catch {
    return null;
  }
}

function htmlAssets(html, pathname) {
  const baseAddress = new URL(pathname, ORIGIN);
  const assets = new Set();

  for (const [, , reference] of html.matchAll(/\b(?:src|href)\s*=\s*(["'])([^"']+)\1/gi)) {
    const address = assetAddress(reference, baseAddress);
    if (address) assets.add(address);
  }

  for (const [, script] of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (!script.includes("__next_f")) continue;
    // Next.js also names client chunks in its inline Flight payload.
    const chunkPattern = /["'\\]((?:\/_next\/)?static\/[\w.~%/-]+\.(?:js|css))(?:[\\'"])/g;
    for (const [, chunk] of script.matchAll(chunkPattern)) {
      assets.add(chunk.startsWith("/") ? chunk : "/_next/" + chunk);
    }
  }
  return assets;
}

function cssAssets(css, stylesheetPath) {
  const baseAddress = new URL(stylesheetPath, ORIGIN);
  const assets = new Set();
  const referencePattern = /(?:url\(\s*|@import\s+)(?:"([^"]+)"|'([^']+)'|([^'")\s]+))/gi;
  for (const [, doubleQuoted, singleQuoted, unquoted] of css.matchAll(referencePattern)) {
    const address = assetAddress(doubleQuoted ?? singleQuoted ?? unquoted, baseAddress);
    if (address) assets.add(address);
  }
  return assets;
}

function contentType(response) {
  return response.headers.get("content-type") ?? "";
}

async function precacheAsset(cache, pathname, visited) {
  if (visited.has(pathname)) return;
  visited.add(pathname);

  const response = await fetch(pathname, { cache: "reload" });
  if (!response.ok) throw new Error("アプリのアセットを取得できませんでした: " + pathname);
  if (contentType(response).includes("text/css")) {
    const css = await response.clone().text();
    await Promise.all([...cssAssets(css, pathname)].map((path) => precacheAsset(cache, path, visited)));
  }
  await cache.put(pathname, response);
}

async function installApp() {
  const cache = await caches.open(CACHE_NAME);
  const pages = await Promise.all(
    PAGES.map(async (pathname) => {
      const response = await fetch(pathname, { cache: "reload", headers: { Accept: "text/html" } });
      if (!response.ok || !contentType(response).includes("text/html")) {
        throw new Error("巡回点検の画面を取得できませんでした: " + pathname);
      }
      return { pathname, response, html: await response.clone().text() };
    }),
  );
  const assets = new Set(APP_ASSETS);
  for (const { pathname, html } of pages) {
    for (const asset of htmlAssets(html, pathname)) assets.add(asset);
  }

  const visited = new Set();
  await Promise.all([...assets].map((path) => precacheAsset(cache, path, visited)));
  await Promise.all(pages.map(({ pathname, response }) => cache.put(pathname, response)));
}

function shellFor(pathname) {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (PAGES.includes(path)) return path;
  // The editor reads the round ID from the real URL after mounting.
  if (path.startsWith("/rounds/")) return "/rounds/new";
  return PAGES.find((page) => page !== "/" && path.startsWith(page + "/"));
}

async function offlinePage(pathname) {
  const shell = shellFor(pathname);
  if (!shell) return undefined;
  const cache = await caches.open(CACHE_NAME);
  return cache.match(shell, { ignoreVary: true });
}

async function pageResponse(request, pathname) {
  const networkResponse = await fetch(request).catch(() => undefined);
  if (networkResponse && networkResponse.status < 500) {
    if (
      PAGES.includes(pathname) &&
      networkResponse.ok &&
      !networkResponse.redirected &&
      contentType(networkResponse).includes("text/html")
    ) {
      await storeResponse(pathname, networkResponse);
    }
    return networkResponse;
  }

  const fallback = await offlinePage(pathname).catch(() => undefined);
  if (fallback) return fallback;
  if (networkResponse) return networkResponse;
  return new Response("オフラインのため、この画面を開けません。通信状態を確認してください。", {
    status: 503,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

async function storeResponse(key, response) {
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(key, response.clone());
  } catch {
    // A full cache must not prevent the online app from working.
  }
}

async function assetResponse(request, pathname) {
  const cache = await caches.open(CACHE_NAME).catch(() => undefined);
  const cached = await cache?.match(request);
  if (cached) return cached;

  // Next.js may append a deployment query to a content-hashed chunk URL.
  if (pathname.startsWith("/_next/static/")) {
    const hashedAsset = await cache?.match(request, { ignoreSearch: true });
    if (hashedAsset) return hashedAsset;
  }

  const response = await fetch(request);
  if (response.ok && !response.redirected) await storeResponse(request, response);
  return response;
}

self.addEventListener("install", (event) => {
  event.waitUntil(installApp().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then(async (names) => {
      const expired = names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME);
      await Promise.all(expired.map((name) => caches.delete(name)));
      await self.clients.claim();
    }),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== ORIGIN) return;
  if (request.mode === "navigate") {
    event.respondWith(pageResponse(request, url.pathname));
  } else if (isAppAsset(url)) {
    event.respondWith(assetResponse(request, url.pathname));
  }
});
