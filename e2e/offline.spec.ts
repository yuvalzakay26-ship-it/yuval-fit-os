import { expect, test as base, type Page } from "@playwright/test";
import { backupReminder } from "../lib/backup-reminder";
import { finishWorkout, seedWelcomeSeen, todayISO } from "./fixtures";
import { flakyServer } from "./support/flaky-server";

// Offline use, slow networks and app updates (public/sw.js). See docs/PWA.md.

const test = base.extend<{ server: Awaited<ReturnType<typeof flakyServer>> }>({
  server: async ({}, provide) => {
    const server = await flakyServer("http://localhost:3939");
    await provide(server);
    await server.close();
  },
  baseURL: async ({ server }, provide) => provide(server.url),
});

// Each test has its own server and browser storage.
test.describe.configure({ mode: "parallel" });

const cachedBuilds = (page: Page) =>
  page.evaluate(async () => (await caches.keys()).filter((name) => name.startsWith("yfos-app-")));
/** Wait until a whole version is stored and in charge of the page. */
const ready = (page: Page) =>
  expect
    .poll(
      () =>
        page.evaluate(
          async () =>
            Boolean(navigator.serviceWorker.controller) &&
            Boolean(await caches.match("/__offline-ready")),
        ),
      { timeout: 20_000 },
    )
    .toBe(true);

async function setUp(page: Page, entries: Record<string, unknown> = {}) {
  await seedWelcomeSeen(page);
  await page.goto("/privacy");
  await page.evaluate((all) => {
    for (const [k, v] of Object.entries(all)) localStorage.setItem(k, JSON.stringify(v));
  }, entries);
  await ready(page);
}
const read = (page: Page, key: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), key);
const nav = (page: Page, href: string) => page.locator(`nav a[href="${href}"]`).click();
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", typeof name === "string" ? { name, exact: true } : { name });
const offlineScreen = (page: Page) => page.getByText("המסך הזה לא זמין בלי חיבור");

const BENCH_DAY = {
  id: "w1",
  date: todayISO(),
  title: "Push",
  muscleGroups: ["chest"],
  exercises: [
    { exerciseId: "bench-press", sets: [{ setNumber: 1, weightKg: 80, reps: 5, completed: true }] },
  ],
};
const CREATINE = {
  id: "s1",
  name: "קריאטין",
  category: "performance",
  dosageText: "5 גרם",
  isActive: true,
  createdAt: "2026-01-01T00:00:00.000Z",
};

test("every main screen opens offline as itself, directly and through links", async ({
  page,
  server,
}) => {
  await setUp(page);
  server.set("down");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const [path, heading] of [
    ["/workouts", "אימונים"],
    ["/nutrition", "תזונה"],
    ["/progress", "התקדמות"],
    ["/measurements", "מדדי גוף"],
    ["/exercises", "תרגילים"],
    ["/settings", "הגדרות"],
    ["/backup", "גיבוי ושחזור"],
    ["/gym", "נוכחות במכון"],
    ["/learn", "מרכז ידע"],
    ["/training-profile", "פרופיל אימון אישי"],
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("יובל");

  // Links keep the running page, so nothing held in memory is lost.
  await page.evaluate(() => ((window as unknown as { alive: boolean }).alive = true));
  for (const [href, heading] of [
    ["/workouts", "אימונים"],
    ["/nutrition", "תזונה"],
    ["/progress", "התקדמות"],
  ]) {
    await nav(page, href);
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }
  expect(await page.evaluate(() => (window as unknown as { alive?: boolean }).alive)).toBe(true);
  expect(errors).toEqual([]);
});

test("a whole day can be logged offline and survives a restart", async ({ page, server }) => {
  await setUp(page, { "yfos:supplements:v1": [CREATINE] });
  server.set("down");

  await page.goto("/");
  await page.getByRole("button", { name: /כוס/ }).first().click();
  await page.locator("li", { hasText: "קריאטין" }).getByRole("button").click();

  await nav(page, "/nutrition");
  await page.getByRole("link", { name: "הוסף אוכל" }).click();
  await page.getByRole("searchbox").fill("אורז");
  await expect(page.getByText(/אורז/).nth(1)).toBeVisible();
  await page.goto("/nutrition/add?foodId=oats");
  await button(page, "שמירה ליומן").click();
  await expect(page).toHaveURL(/\/nutrition$/);

  await page.goto("/workouts?start=tpl-legs");
  await page.getByLabel('משקל (ק"ג), סט 1').first().fill("100");
  await finishWorkout(page);
  await expect(page.getByTestId("workout-completion")).toBeVisible();

  await page.reload();
  expect(await read(page, "yfos:workouts")).toHaveLength(1);
  expect(await read(page, "yfos:foodLogs")).toHaveLength(1);
  expect((await read(page, "yfos:water-logs:v1"))[0].entries).toHaveLength(1);
  expect(await read(page, "yfos:supplement-logs:v1")).toHaveLength(1);
});

test("addresses with a query show the right content offline", async ({ page, server }) => {
  await setUp(page, { "yfos:supplements:v1": [CREATINE] });
  server.set("down");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/nutrition/supplements/add?id=s1");
  await expect(page.getByLabel("שם התוסף")).toHaveValue("קריאטין");
  await page.goto("/nutrition?date=2026-12-20");
  await expect(page.getByText("יום ראשון, 20 בדצמבר")).toBeVisible();
  await page.getByRole("link", { name: "הוסף אוכל" }).click();
  await expect(page.getByTestId("diary-date")).toHaveText("יום ראשון, 20 בדצמבר");
  expect(errors).toEqual([]);
});

test("a page that isn't stored says so, and never shows Today", async ({ page, server }) => {
  await setUp(page, { "yfos:workouts": [BENCH_DAY] });
  await page.goto("/exercises/squat");
  await expect
    .poll(() => page.evaluate(async () => Boolean(await caches.match("/exercises/squat"))))
    .toBe(true);
  server.set("down");
  const title = await page.locator("h1").textContent();
  await page.reload();
  await expect(page.locator("h1")).toHaveText(title!);
  await expect(offlineScreen(page)).toHaveCount(0);

  await page.goto("/exercises/bench-press");
  await expect(offlineScreen(page)).toBeVisible();
  await expect(page).toHaveURL(/\/exercises\/bench-press$/);
  await expect(page.getByText("יובל")).toHaveCount(0);
  await nav(page, "/workouts");
  await expect(page.getByRole("heading", { level: 1, name: "אימונים" })).toBeVisible();

  // Through a link, and back to normal once there is a connection.
  await page.goto("/progress");
  await page.locator('a[href^="/exercises/bench-press"]').first().click();
  await expect(offlineScreen(page)).toBeVisible();
  server.set("ok");
  await button(page, "ניסיון נוסף").click();
  await expect(offlineScreen(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/exercises\/bench-press/);
});

test("a stalled network falls back to the stored page quickly", async ({ page, server }) => {
  await setUp(page);
  await page.goto("/");
  server.set("slow");
  let start = Date.now();
  await page.goto("/workouts");
  await expect(page.getByRole("heading", { level: 1, name: "אימונים" })).toBeVisible();
  expect(Date.now() - start).toBeLessThan(5000);
  // It doesn't wait again on every screen.
  start = Date.now();
  await nav(page, "/progress");
  await expect(page.getByRole("heading", { level: 1, name: "התקדמות" })).toBeVisible();
  expect(Date.now() - start).toBeLessThan(1500);
});

test("barcodes: a saved product opens offline, an unknown one can be typed in", async ({
  page,
  context,
  server,
}) => {
  await context.route("https://world.openfoodfacts.org/**", (route) => route.abort());
  const product = {
    id: "barcode-7290004127329",
    name: "קוטג׳ שמור",
    quantity: "100 גרם",
    calories: 97,
    protein: 11,
    carbs: 4,
    fat: 5,
    createdAt: "2026-01-01T00:00:00.000Z",
    product: { barcode: "7290004127329", source: "openfoodfacts" },
  };
  await setUp(page, { "yfos:barcode-products:v1": [product] });
  server.set("down");
  await page.goto("/nutrition/add?scan=7290004127329");
  await expect(page.getByText("קוטג׳ שמור").first()).toBeVisible();
  await page.goto("/nutrition/add?scan=5449000000996");
  await expect(page.getByText(/אפשר לנסות שוב, או להזין את המוצר מהתווית/)).toBeVisible();
});

/* ------------------------------- Updates ------------------------------- */

test("an update keeps all data and the open workout, and works offline", async ({
  page,
  server,
}) => {
  await setUp(page, { "yfos:supplements:v1": [CREATINE] });
  await page.goto("/exercises/squat");
  await expect
    .poll(() => page.evaluate(async () => Boolean(await caches.match("/exercises/squat"))))
    .toBe(true);
  await page.goto("/workouts?new=1");
  await page.locator("#workout-title").fill("לפני העדכון");
  await expect
    .poll(async () => (await read(page, "yfos:active-workout-draft:v1"))?.title)
    .toBe("לפני העדכון");
  const [first] = await cachedBuilds(page);
  const data = () =>
    page.evaluate(() =>
      JSON.stringify(Object.entries(localStorage).filter(([k]) => k !== "yfos:backup-meta:v1").sort()),
    );
  const before = await data();
  await page.evaluate(() => ((window as unknown as { alive: boolean }).alive = true));

  server.deploy("second-build");
  await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
  await expect.poll(() => cachedBuilds(page)).toEqual([first, "yfos-app-second-build"]);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const cache = await caches.open("yfos-app-second-build");
        return Boolean(await cache.match("/__offline-ready"));
      }),
    )
    .toBe(true);
  // The running page isn't interrupted.
  expect(await page.evaluate(() => (window as unknown as { alive?: boolean }).alive)).toBe(true);
  await expect(page.locator("#workout-title")).toHaveValue("לפני העדכון");
  expect(await data()).toBe(before);

  server.set("down");
  await page.goto("/exercises/squat");
  await expect(offlineScreen(page)).toHaveCount(0);
  await page.goto("/workouts");
  await button(page, "המשך אימון").click();
  await expect(page.locator("#workout-title")).toHaveValue("לפני העדכון");
  expect(await page.content()).toContain("second-build");

  // Only the version before the current one is kept.
  server.set("ok");
  server.deploy("third-build");
  await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
  await expect
    .poll(() => cachedBuilds(page))
    .toEqual(["yfos-app-second-build", "yfos-app-third-build"]);
});

test("an update that can't finish leaves the working version alone", async ({ page, server }) => {
  await setUp(page);
  server.deploy("broken-build");
  server.set("partial");
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    await registration.update();
    const worker = registration.installing;
    if (!worker) throw new Error("no update was found");
    await new Promise<void>((resolve) => {
      worker.addEventListener("statechange", () => worker.state === "redundant" && resolve());
    });
  });
  server.set("down");
  await page.goto("/progress");
  await expect(page.getByRole("heading", { level: 1, name: "התקדמות" })).toBeVisible();
  expect(await page.content()).not.toContain("broken-build");
});

/* --------------------------- Storage and backup -------------------------- */

test("the storage status is what the browser reports", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { grant?: boolean; asked?: number };
    let kept = false;
    navigator.storage.persisted = async () => kept;
    navigator.storage.persist = async () => {
      w.asked = (w.asked ?? 0) + 1;
      kept = Boolean(w.grant);
      return kept;
    };
  });
  await setUp(page);
  await page.goto("/backup");
  const card = page.getByTestId("device-status");
  await expect(card).toContainText("לא אושר");
  await expect(card).toContainText("מוכן");
  // Nothing is stored yet, so nothing was asked.
  expect(await page.evaluate(() => (window as unknown as { asked?: number }).asked)).toBeUndefined();
  await button(page, "בקשת אחסון קבוע").click();
  await expect(button(page, /הדפדפן לא אישר/)).toBeVisible();
  await expect(card).toContainText("לא אושר");
  await page.evaluate(() => ((window as unknown as { grant: boolean }).grant = true));
  await button(page, /הדפדפן לא אישר/).click();
  await expect(card).toContainText("מופעל");
  await expect(card.getByRole("button")).toHaveCount(0);
});

test("the backup reminder follows the last backup", async ({ page }) => {
  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
  const water = [{ date: todayISO(), totalMl: 250, entries: [{ id: "w", amountMl: 250 }] }];
  await setUp(page, {
    "yfos:water-logs:v1": water,
    "yfos:backup-meta:v1": { lastExportedAt: daysAgo(40) },
  });
  await page.goto("/");
  const row = page.getByTestId("backup-reminder");
  await expect(row).toContainText("עברו 40 ימים");
  await button(page, "להזכיר בעוד שבוע").click();
  await expect(row).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: /כוס/ }).first()).toBeVisible();
  await expect(row).toHaveCount(0);

  await page.evaluate(
    (at) => localStorage.setItem("yfos:backup-meta:v1", JSON.stringify({ lastExportedAt: at })),
    daysAgo(40),
  );
  await page.reload();
  await row.getByRole("link").click();
  await Promise.all([page.waitForEvent("download"), button(page, "ייצא גיבוי").click()]);
  await nav(page, "/");
  await expect(page.getByRole("button", { name: /כוס/ }).first()).toBeVisible();
  await expect(row).toHaveCount(0);
});

test("reminder dates", () => {
  const at = (day: string) => ({ lastExportedAt: `${day}T12:00:00.000Z` });
  const days = ["2026-12-20", "2026-12-01"];
  expect(backupReminder({}, [], "2026-12-25")).toBeNull();
  expect(backupReminder({}, ["2026-12-20"], "2026-12-25")).toBeNull();
  expect(backupReminder({}, days, "2026-12-25")).toEqual({ lastBackupDays: null });
  expect(backupReminder(at("2026-11-26"), days, "2026-12-25")).toBeNull();
  expect(backupReminder(at("2026-11-25"), days, "2026-12-25")).toEqual({ lastBackupDays: 30 });
  expect(backupReminder({ lastExportedAt: "x" }, days, "2026-12-25")).toEqual({ lastBackupDays: null });
  const restored = { ...at("2026-10-01"), lastRestoredBackupCreatedAt: "2026-12-20T12:00:00.000Z" };
  expect(backupReminder(restored, days, "2026-12-25")).toBeNull();
  const snoozed = { ...at("2026-10-01"), reminderSnoozedUntil: "2026-12-26" };
  expect(backupReminder(snoozed, days, "2026-12-25")).toBeNull();
  expect(backupReminder(snoozed, days, "2026-12-26")).not.toBeNull();
});
