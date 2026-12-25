/*
 * Service worker: opens the app without a network. See docs/PWA.md.
 *
 * Each build is cached whole, under its own name, while its worker installs: every page,
 * every script and font. The worker only takes over once that is complete, so a cached page
 * always has the scripts it needs, and a failed update leaves the working version alone.
 *
 *  - Pages: the network first. After SLOW_MS, or when it fails, the cached copy of that
 *    same page. A page that isn't cached gets /offline, never another page.
 *  - Scripts and fonts: their names change with their content, so the cache first.
 *  - Images: the cached one at once, refreshed in the background.
 *
 * Never handled, so never cached: anything but GET, other sites, /api/, and requests with an
 * Authorization header. Pages hold no user data; that lives in localStorage, which a worker
 * can't reach, so no update can touch it.
 */

// scripts/sw-build.mjs writes this file to public/sw.js with the build's list on top, so
// every deployment changes it, which is how browsers notice an update.
const { id, assets, pages } = self.YFOS_BUILD;

const PREFIX = "yfos-app-";
const CACHE = PREFIX + id;
const IMAGES = "yfos-images";
const OFFLINE = "/offline";
/** Present once a build is cached completely (lib/offline-status.ts looks for it). */
const READY = "/__offline-ready";
const EXTRAS = ["/manifest.webmanifest", "/icons/icon-192.png"];

const SLOW_MS = 2500;
/** After a slow or failed page, how long to answer from the cache without waiting again. */
const SLOW_FOR_MS = 30_000;
const MAX_IMAGES = 400;
const MAX_VISITED = 60;

const knownAssets = new Set(assets);
const precached = new Set(pages);

/* ------------------------------- Filling ------------------------------- */

/** Each page is kept twice: as HTML, and as the data Next.js loads for in-app links. */
const dataKey = (path) => `${path}?rsc`;

async function fetchOk(url, init) {
  const response = await fetch(url, { cache: "no-cache", priority: "low", ...init });
  if (!response.ok || response.redirected) throw new Error(`${response.status} ${url}`);
  return response;
}

/** Store both forms of a page, provided they belong to this build. */
async function storePage(cache, path) {
  const load = async (pattern, init) => {
    const response = await fetchOk(path, init);
    const body = await response.text();
    for (const [, asset] of body.matchAll(pattern)) {
      if (!knownAssets.has(asset)) throw new Error(`${path} is from another build`);
    }
    const headers = new Headers(response.headers);
    for (const name of ["vary", "content-encoding", "content-length"]) headers.delete(name);
    return new Response(body, { headers });
  };
  const [html, data] = await Promise.all([
    // Tags only: the data inside the HTML is cut into pieces, sometimes mid-address.
    load(/ (?:src|href)="(\/_next\/static\/[^"?]+)/g),
    load(/"(\/_next\/static\/[^"?]+)/g, { headers: { RSC: "1" } }),
  ]);
  await Promise.all([cache.put(path, html), cache.put(dataKey(path), data)]);
}

async function storeAsset(cache, url) {
  // Most files are the same as in the previous build.
  await cache.put(url, (await caches.match(url)) ?? (await fetchOk(url)));
}

const visitedPages = async (cache) =>
  (await cache.keys())
    .map((request) => new URL(request.url))
    .filter((url) => !url.search && url.pathname.startsWith("/exercises/"))
    .map((url) => url.pathname);

/** Two at a time, so the user's own requests don't wait behind the whole build. */
async function inTurn(tasks) {
  const queue = [...tasks];
  const work = async () => {
    for (let task = queue.shift(); task; task = queue.shift()) await task();
  };
  await Promise.all([work(), work()]);
}

async function install() {
  const older = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE);
  const cache = await caches.open(CACHE);
  await inTurn([
    ...assets.map((url) => () => storeAsset(cache, url)),
    ...pages.map((path) => () => storePage(cache, path)),
    ...EXTRAS.map((url) => async () => cache.put(url, await fetchOk(url))),
  ]);
  // Pages the user opened in the previous version stay available. Nice to have only.
  if (older.length > 0) {
    const visited = await visitedPages(await caches.open(older[older.length - 1]));
    await inTurn(visited.map((path) => () => storePage(cache, path).catch(() => {})));
  }
  await cache.put(READY, new Response(id));
  await self.skipWaiting();
}

async function activate() {
  // The build before this one stays, for tabs that still run it and may need its scripts.
  const old = (await caches.keys()).filter(
    (name) => name !== CACHE && (name.startsWith(PREFIX) || name.startsWith("yfos-cache-")),
  );
  await Promise.all(old.slice(0, -1).map((name) => caches.delete(name)));
  await self.clients.claim();
}

self.addEventListener("install", (event) => event.waitUntil(install()));
self.addEventListener("activate", (event) => event.waitUntil(activate()));

// An exercise page was opened: keep it too. There are too many to cache them all.
self.addEventListener("message", (event) => {
  const path = event.data?.keepPage;
  if (typeof path !== "string" || !/^\/exercises\/[^/?#]+$/.test(path)) return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      if (await cache.match(path)) return;
      await storePage(cache, path);
      for (const old of (await visitedPages(cache)).slice(0, -MAX_VISITED)) {
        await Promise.all([cache.delete(old), cache.delete(dataKey(old))]);
      }
    })().catch(() => {}),
  );
});

/* ------------------------------ Answering ------------------------------ */

let slowUntil = 0;

/** The network's answer, or undefined when it fails, is broken, or takes too long. */
async function fromNetwork(request, mayGiveUp) {
  const answer = fetch(request).then(
    (response) => {
      slowUntil = 0;
      return response.status >= 500 && mayGiveUp ? undefined : response;
    },
    () => undefined,
  );
  if (!mayGiveUp) return answer;
  const wait = Date.now() < slowUntil ? 0 : SLOW_MS;
  const response = await Promise.race([
    answer,
    new Promise((resolve) => setTimeout(resolve, wait)),
  ]);
  if (!response) slowUntil = Date.now() + SLOW_FOR_MS;
  return response;
}

async function answerPage(request, isData) {
  const cache = await caches.open(CACHE);
  const path = new URL(request.url).pathname.replace(/(.)\/$/, "$1");
  // The query is read in the browser, so one copy of a page serves every query.
  const cached = await cache.match(isData ? dataKey(path) : path);
  const response = (await fromNetwork(request, cached !== undefined)) ?? cached;
  if (!response) {
    // Without data Next.js loads the page itself, which leads to the offline page.
    if (isData) return Response.error();
    return (await cache.match(OFFLINE)) ?? Response.error();
  }
  // A copy, so that it carries the requested address and not the cached one.
  return response === cached
    ? new Response(cached.body, { status: 200, headers: cached.headers })
    : response;
}

async function answerAsset(request) {
  const path = new URL(request.url).pathname;
  const cached = await caches.match(path);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && knownAssets.has(path)) {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(path, copy)).catch(() => {});
  }
  return response;
}

async function answerImage(event) {
  const { request } = event;
  const cache = await caches.open(IMAGES);
  const cached = await cache.match(request.url);
  const fresh = fetch(request).then(async (response) => {
    if (response.status === 200 && response.type === "basic") {
      await cache.put(request.url, response.clone()).catch(() => {});
      if (!cached) {
        const keys = await cache.keys();
        await Promise.all(keys.slice(0, -MAX_IMAGES).map((key) => cache.delete(key)));
      }
    }
    return response;
  });
  if (!cached) return fresh;
  event.waitUntil(fresh.catch(() => {}));
  return cached;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/") ||
    request.headers.has("authorization")
  ) {
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(answerAsset(request));
  } else if (request.mode === "navigate") {
    event.respondWith(answerPage(request, false));
  } else if (request.headers.has("rsc")) {
    // Prefetches are optional pieces of a page. Only a real visit needs an answer.
    if (request.headers.has("next-router-prefetch")) return;
    event.respondWith(answerPage(request, true));
  } else if (request.destination === "image") {
    event.respondWith(answerImage(event));
  } else if (precached.has(url.pathname) || EXTRAS.includes(url.pathname)) {
    event.respondWith(answerPage(request, false));
  }
});
