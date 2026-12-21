/*
 * Minimal, update-safe service worker for Yuval Fit OS.
 *
 * Strategy: NETWORK-FIRST. When online, the network response is always used
 * (so web updates show up immediately — no stale app), and a copy is cached
 * only as an offline fallback. New SW versions activate right away.
 *
 * SECURITY — the cache only ever holds the public app shell:
 *  - never handled or cached: non-GET, cross-origin (Supabase, Anthropic, …),
 *    anything under /api/, and any request carrying an Authorization header;
 *  - responses marked `no-store` / `private` are not cached, EXCEPT page
 *    navigations: every HTML page is the same public app shell (no user data is
 *    ever rendered on the server — fitness data lives only in localStorage), and
 *    some pages are dynamic (no-store) yet must still open offline.
 */
const CACHE = "yfos-cache-v2";
const APP_SHELL = [
  "/",
  "/workouts",
  "/exercises",
  "/nutrition",
  "/progress",
  "/settings",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(APP_SHELL)).catch(() => {}),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

function isBypassed(request, url) {
  if (request.method !== "GET") return true;
  if (url.origin !== self.location.origin) return true;
  if (url.pathname.startsWith("/api/")) return true;
  if (request.headers.has("authorization")) return true;
  return false;
}

function isCacheable(request, response) {
  if (!response || response.status !== 200 || response.type !== "basic") return false;
  if (request.mode === "navigate") return true;
  const cacheControl = (response.headers.get("cache-control") || "").toLowerCase();
  return !cacheControl.includes("no-store") && !cacheControl.includes("private");
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (isBypassed(request, url)) return; // straight to the network, never cached
  event.respondWith(networkFirst(request));
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const fresh = await fetch(request);
    if (isCacheable(request, fresh)) {
      cache.put(request, fresh.clone()).catch(() => {});
    }
    return fresh;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    if (request.mode === "navigate") {
      const shell = await cache.match("/");
      if (shell) return shell;
    }
    throw new Error("offline and resource not cached");
  }
}
