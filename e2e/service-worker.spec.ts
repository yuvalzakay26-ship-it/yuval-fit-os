import { test, expect } from "@playwright/test";
import { seedWelcomeSeen } from "./fixtures";

// Service-worker cache safety (public/sw.js). Runs on the :3939 production build,
// where the worker registers. Pins that API responses and authenticated requests
// are never cached, while the public app shell still is (offline support).

const CACHE = "yfos-cache-v2";

test("API and authenticated responses are never cached; the app shell is", async ({
  page,
}) => {
  await seedWelcomeSeen(page);
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  // Reload so the (claimed) worker controls this page's requests.
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);

  const result = await page.evaluate(async (cacheName) => {
    await fetch("/api/nutrition/analyze-photo");
    await fetch("/gym", { headers: { Authorization: "Bearer e2e" } });
    await fetch("/learn");
    // Give the worker's async cache.put a moment to settle.
    await new Promise((resolve) => setTimeout(resolve, 300));
    const cache = await caches.open(cacheName);
    // Exact path+query: Next also prefetches RSC payloads (`/gym?_rsc=…`), which
    // are public shell data and may legitimately be cached.
    const urls = (await cache.keys()).map((r) => {
      const u = new URL(r.url);
      return u.pathname + u.search;
    });
    return {
      api: urls.some((u) => u.startsWith("/api/")),
      authed: urls.includes("/gym"),
      shell: urls.includes("/"),
      learn: urls.includes("/learn"),
    };
  }, CACHE);

  expect(result.api).toBe(false);
  expect(result.shell).toBe(true);
  expect(result.learn).toBe(true);
  expect(result.authed).toBe(false);
});
