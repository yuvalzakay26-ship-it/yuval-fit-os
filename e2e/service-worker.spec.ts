import { test, expect } from "@playwright/test";
import { seedWelcomeSeen } from "./fixtures";

// Service-worker cache safety (public/sw.js). Runs on the :3939 production build,
// where the worker registers. Pins that API responses and authenticated requests
// are never cached, while the public app shell still is (offline support).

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

  const result = await page.evaluate(async () => {
    await fetch("/api/nutrition/analyze-photo");
    await fetch("/gym", { headers: { Authorization: "Bearer e2e" } });
    await fetch("/learn");
    // Give the worker's async cache.put a moment to settle.
    await new Promise((resolve) => setTimeout(resolve, 300));
    const urls: string[] = [];
    let authed = false;
    for (const name of await caches.keys()) {
      for (const request of await (await caches.open(name)).keys()) {
        const u = new URL(request.url);
        urls.push(u.pathname + u.search);
        authed ||= request.headers.has("authorization");
      }
    }
    return {
      api: urls.some((u) => u.startsWith("/api/")),
      authed,
      shell: urls.includes("/"),
      learn: urls.includes("/learn"),
    };
  });

  expect(result.api).toBe(false);
  expect(result.shell).toBe(true);
  expect(result.learn).toBe(true);
  expect(result.authed).toBe(false);
});
