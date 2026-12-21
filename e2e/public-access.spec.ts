import { test, expect, type Page } from "@playwright/test";

// Public access QA (docs/PUBLIC_ACCESS.md): the app has no authentication and
// opens directly on the dashboard. Runs at 360px and 390px on :3941, whose build
// has a dummy Supabase config present and whose server has the AI switch ON with a
// dummy key. Pins:
//   • a brand-new visitor lands on a usable dashboard, with nothing on top;
//   • no sign-in UI anywhere, and no request to Supabase or any other origin;
//   • existing local data (and leftover auth keys) survive untouched;
//   • welcome is re-openable from Settings only;
//   • anonymous AI requests are rejected even if the switch is on.

const AUTH_UI = 'input[type="password"], input[type="email"], [data-auth-gate]';

function trackExternalRequests(page: Page): string[] {
  const external: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (/^https?:$/.test(url.protocol) && url.hostname !== "localhost") {
      external.push(request.url());
    }
  });
  return external;
}

test("a new visitor lands directly on a usable Hebrew RTL dashboard", async ({
  page,
}) => {
  const external = trackExternalRequests(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "פעולות מהירות" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "he");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(AUTH_UI)).toHaveCount(0);
  const overflowsX = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflowsX).toBe(false);

  // Nothing intercepts a real click.
  await page.locator('nav a[href="/more"]').click();
  await expect(page).toHaveURL(/\/more$/);
  expect(external).toEqual([]);
});

test("every main screen opens with no sign-in and no external request", async ({
  page,
}) => {
  const external = trackExternalRequests(page);
  for (const path of [
    "/workouts",
    "/nutrition",
    "/nutrition/water",
    "/nutrition/supplements",
    "/progress",
    "/gym",
    "/exercises",
    "/recipes",
    "/training-profile",
    "/learn",
    "/more",
    "/backup",
    "/settings",
  ]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.locator("main"), path).toBeVisible();
    await expect(page.locator(AUTH_UI), path).toHaveCount(0);
    await expect(page.getByRole("button", { name: /התחבר|התנתק/ }), path).toHaveCount(0);
  }
  expect(external).toEqual([]);
});

test("existing local data and leftover auth keys are preserved", async ({ page }) => {
  const seeded: Record<string, string> = {
    "yfos:settings": JSON.stringify({ theme: "dark", waterGoalMl: 3100 }),
    "yfos:foodLogs": JSON.stringify([
      {
        id: "kept",
        date: "2026-01-02",
        mealType: "lunch",
        foodName: "נשמר",
        calories: 500,
        protein: 40,
        carbs: 30,
        fat: 10,
        createdAt: "2026-01-02T10:00:00.000Z",
      },
    ]),
    "yfos:personal-profile:v1": JSON.stringify({ goal: "להתחזק" }),
    // Left behind on devices that signed in to the old beta.
    "sb-old-auth-token": JSON.stringify({ access_token: "expired" }),
    "yfos:admin-access-granted:v1": "1",
  };
  await page.addInitScript((entries) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
  }, seeded);

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "פעולות מהירות" })).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.goto("/nutrition");
  await page.goto("/settings");
  await page.reload();
  const after = await page.evaluate(
    (keys) => Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)])),
    Object.keys(seeded),
  );
  expect(after).toEqual(seeded);
});

test("the welcome screen appears only when re-opened from Settings", async ({
  page,
}) => {
  await page.addInitScript(() =>
    sessionStorage.setItem("yfos:profile-onboarding-dismissed-session:v1", "1"),
  );
  await page.goto("/settings");
  await expect(page.locator("[data-welcome-gate]")).toHaveCount(0);
  await page.getByRole("button", { name: "הצג מסך פתיחה" }).click();
  await expect(page.locator("[data-welcome-gate]")).toBeVisible();
  await page.getByRole("button", { name: "כניסה למערכת" }).click();
  await expect(page.locator("[data-welcome-gate]")).toHaveCount(0);
  await page.goto("/");
  await expect(page.locator("[data-welcome-gate]")).toHaveCount(0);
});

test("legal pages show no personal contact details", async ({ page }) => {
  for (const path of ["/privacy", "/terms"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator('a[href^="tel:"], a[href*="wa.me"]')).toHaveCount(0);
  }
});

test("the retired admin route does not exist", async ({ page }) => {
  const response = await page.goto("/admin/beta");
  expect(response?.status()).toBe(404);
});

test("AI endpoint rejects anonymous requests even when switched on", async ({
  request,
}) => {
  const multipart = {
    image: {
      name: "plate.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
    },
  };
  const anonymous = await request.post("/api/nutrition/analyze-photo", { multipart });
  expect(anonymous.status()).toBe(401);
  expect((await anonymous.json()).error).toBe("unauthorized");
  expect(anonymous.headers()["cache-control"]).toContain("no-store");

  const bogus = await request.post("/api/nutrition/analyze-photo", {
    multipart,
    headers: { Authorization: "Bearer not-a-real-token" },
  });
  expect(bogus.status()).toBe(401);
});
