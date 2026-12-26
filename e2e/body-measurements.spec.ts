import { test, expect, type Page } from "@playwright/test";
import { malformedModule } from "../lib/backup-validation";
import {
  bodyTrend,
  currentBodyWeight,
  keepsAllMeasurements,
  latestValue,
  parseMeasure,
  sanitizeBodyMeasurements,
} from "../lib/body-measurements";
import type { BodyMeasurement, BodyValues } from "../lib/fitness-types";
import { seedWelcomeSeen } from "./fixtures";

// Body measurements (docs/BODY_MEASUREMENTS.md). The clock is fixed to Wednesday 2026-12-23.
const NOW = new Date(2026, 11, 23, 10, 0, 0);
const KEY = "yfos:body-measurements:v1";
const PROFILE = "yfos:personal-profile:v1";

const entry = (date: string, values: BodyValues): BodyMeasurement => ({
  id: `b-${date}`,
  date,
  ...values,
  createdAt: `${date}T08:00:00.000Z`,
});

const HISTORY = [
  entry("2026-08-01", { weightKg: 84, waistCm: 92 }),
  entry("2026-11-25", { weightKg: 80.5 }),
  entry("2026-12-10", { weightKg: 79.2, chestCm: 101 }),
  entry("2026-12-21", { waistCm: 88.5 }),
];
const SORTED = sanitizeBodyMeasurements(HISTORY);

test("the current weight is the last dated one, else the undated profile weight", () => {
  expect(currentBodyWeight(SORTED, "90")).toEqual({ kg: 79.2, date: "2026-12-10" });
  // Measuring something else doesn't replace the baseline.
  expect(currentBodyWeight([SORTED[0]], "90")).toEqual({ kg: 90, date: null });
  for (const unknown of [undefined, "", "0", "abc"]) {
    expect(currentBodyWeight([], unknown)).toBeNull();
  }
});

test("trends use only what was measured, and changes need two values", () => {
  expect(bodyTrend(SORTED, "weightKg", "month", NOW)).toEqual({
    points: [
      { date: "2026-11-25", value: 80.5 },
      { date: "2026-12-10", value: 79.2 },
    ],
    change: -1.3,
  });
  expect(bodyTrend(SORTED, "weightKg", "all", NOW).change).toBe(-4.8);
  expect(bodyTrend(SORTED, "waistCm", "month", NOW)).toMatchObject({ change: null });
  expect(bodyTrend(SORTED, "armsCm", "all", NOW)).toEqual({ points: [], change: null });
  expect(latestValue(SORTED, "waistCm")).toEqual({ date: "2026-12-21", value: 88.5 });
  expect(latestValue(SORTED, "thighsCm")).toBeNull();
});

test("unusable values are left out, never read as zero", () => {
  const mixed = [
    { id: "a", date: "2026-12-01", weightKg: 0, waistCm: 80 },
    { id: "b", date: "2026-02-31", weightKg: 80 },
    { id: "c", date: "2026-12-02" },
    null,
  ];
  expect(sanitizeBodyMeasurements(mixed)).toEqual([
    { id: "a", date: "2026-12-01", waistCm: 80, createdAt: "" },
  ]);
  expect(keepsAllMeasurements(mixed)).toBe(false);
  expect(keepsAllMeasurements([mixed[0]])).toBe(false);
  expect(keepsAllMeasurements(HISTORY)).toBe(true);
  expect([" 72,5 ", "72.", "", "7x", "-3"].map(parseMeasure)).toEqual([72.5, 72, null, NaN, NaN]);
});

test("backups check measurements, and older ones without them stay valid", () => {
  expect(malformedModule({ bodyMeasurements: HISTORY })).toBeNull();
  expect(malformedModule({ bodyMeasurements: null })).toBeNull();
  expect(malformedModule({})).toBeNull();
  for (const bad of [{}, [null], [{ id: "a", date: "x" }], [entry("2026-12-01", { weightKg: 0 })]]) {
    expect(malformedModule({ bodyMeasurements: bad })).toBe("bodyMeasurements");
  }
});

async function open(page: Page, path: string, data: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(NOW);
  await seedWelcomeSeen(page);
  // Once only, so reloading keeps what the test changed.
  await page.addInitScript((seed) => {
    if (localStorage.getItem("test:seeded")) return;
    localStorage.setItem("test:seeded", "1");
    for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, JSON.stringify(v));
  }, data);
  await page.goto(path);
}
const stored = (page: Page, key = KEY) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), key);
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const weightTile = (page: Page) => page.getByTestId("body-latest").locator("[data-metric=weightKg]");

test("add, fill in the same day, edit and delete; the profile weight is kept", async ({ page }) => {
  const profile = { weightKg: "90", heightCm: "178", updatedAt: "2026-12-01" };
  await open(page, "/measurements", { [PROFILE]: profile });
  await expect(weightTile(page)).toContainText("90");
  await expect(weightTile(page)).toContainText("מהפרופיל, ללא תאריך");
  expect(await stored(page)).toBeNull();

  await button(page, "הוספת מדידה").click();
  await expect(button(page, "שמירה")).toBeDisabled();
  await page.getByLabel('משקל (ק"ג)').fill("7");
  await expect(page.getByText("מספר בין 20 ל־400.")).toBeVisible();
  await expect(button(page, "שמירה")).toBeDisabled();
  await page.getByLabel('משקל (ק"ג)').fill("79,4");
  await button(page, "שמירה").click();
  await expect(weightTile(page)).toContainText("79.4");
  await expect(weightTile(page)).toContainText("23.12");
  await expect(page.getByTestId("body-change")).toContainText("מדידה אחת");

  // The same day again: only what was entered changes.
  await button(page, "הוספת מדידה").click();
  await expect(page.getByText("כבר יש מדידה ביום הזה.")).toBeVisible();
  await page.getByLabel('מותניים (ס"מ)').fill("88");
  await button(page, "שמירה").click();
  const row = page.getByTestId("body-measurement");
  await expect(row).toHaveCount(1);
  expect(await stored(page)).toMatchObject([{ date: "2026-12-23", weightKg: 79.4, waistCm: 88 }]);

  await row.getByRole("button").click();
  await page.getByRole("menuitem", { name: "עריכה" }).click();
  await page.getByLabel("תאריך").fill("2026-12-24");
  await expect(page.getByText("בחר תאריך תקין, עד היום.")).toBeVisible();
  await page.getByLabel("תאריך").fill("2026-12-20");
  await page.getByLabel('מותניים (ס"מ)').fill("");
  await button(page, "שמירה").click();
  await expect(weightTile(page)).toContainText("20.12");
  const [edited] = await stored(page);
  expect(edited).toMatchObject({ date: "2026-12-20", weightKg: 79.4 });
  expect(edited).not.toHaveProperty("waistCm");

  await page.reload();
  await expect(weightTile(page)).toContainText("79.4");
  await row.getByRole("button").click();
  await page.getByRole("menuitem", { name: "מחיקת מדידה" }).click();
  await expect(row).toHaveCount(0);
  await expect(weightTile(page)).toContainText("מהפרופיל, ללא תאריך");
  expect(await stored(page, PROFILE)).toEqual(profile);
});

test("the chart and the change follow the metric and the period", async ({ page }) => {
  await open(page, "/measurements", { [KEY]: HISTORY });
  const chart = page.getByTestId("body-chart");
  const change = page.getByTestId("body-change");
  await expect(chart.locator("circle")).toHaveCount(2);
  await expect(change).toContainText("−1.3");
  await expect(change).toContainText("בין 25.11 ל־10.12");
  await button(page, "הכל").click();
  await expect(change).toContainText("−4.8");
  await expect(page.getByTestId("body-measurement")).toHaveCount(4);
  await button(page, "שבוע").click();
  await expect(page.getByTestId("body-trend")).toContainText("האחרונה: 10.12");
  await page.locator("[data-metric=waistCm]").click();
  await expect(page.getByTestId("body-chart-value")).toContainText('88.5 ס"מ');
  await expect(page.locator("[data-metric=armsCm]")).toContainText("—");
  await expect(page.locator("[data-metric=armsCm]")).toContainText("לא נמדד");
});

test("every screen shows the same current weight; the calculator doesn't set it", async ({ page }) => {
  const profile = { goal: "להתחזק", weightKg: "90", updatedAt: "2026-12-01" };
  await open(page, "/progress", { [PROFILE]: profile, [KEY]: HISTORY, "yfos:settings": { bodyWeightKg: 66 } });
  await expect(page.getByTestId("progress-habits")).toContainText('משקל 79.2 ק"ג (10.12)');
  await page.goto("/training-profile");
  await expect(page.getByText("79.2 ק״ג")).toBeVisible();
  await expect(page.getByText("90 ק״ג")).toHaveCount(0);
  // The calculator keeps its own number, and changing it measures nothing.
  await page.goto("/settings");
  await page.getByRole("button", { name: /חשב יעד חלבון/ }).click();
  await page.getByLabel("משקל גוף (ק״ג)").fill("70");
  await expect.poll(async () => (await stored(page, "yfos:settings")).bodyWeightKg).toBe(70);
  expect(await stored(page)).toEqual(HISTORY);
});

test("a calculator weight alone leaves the body weight unknown", async ({ page }) => {
  await open(page, "/progress", {
    "yfos:settings": { bodyWeightKg: 66 },
    "yfos:water-logs:v1": [{ date: "2026-12-23", totalMl: 500, entries: [] }],
  });
  const habits = page.getByTestId("progress-habits");
  await expect(habits).toContainText("עדיין לא נרשמו");
  await expect(habits).not.toContainText("66");
  await habits.getByRole("link", { name: "כל המדידות" }).click();
  await expect(page.getByText("אין עדיין מדידות")).toBeVisible();
  expect(await stored(page)).toBeNull();
});

test("measurements survive a backup and restore", async ({ page }) => {
  await open(page, "/backup", { [KEY]: HISTORY });
  const download = page.waitForEvent("download");
  await button(page, "ייצא גיבוי").click();
  const chunks: Buffer[] = [];
  for await (const chunk of await (await download).createReadStream()) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");
  expect(JSON.parse(text).data.bodyMeasurements).toEqual(HISTORY);
  await page.evaluate((k) => localStorage.removeItem(k), KEY);
  await page.reload();
  await page.locator("input[type=file]").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(text),
  });
  await expect(page.getByText("מדידות גוף", { exact: true })).toBeVisible();
  await button(page, "שחזר עכשיו").click();
  await page.getByRole("dialog").getByRole("button", { name: "שחזר עכשיו" }).click();
  await expect.poll(() => stored(page)).toEqual(HISTORY);
});

test("a refused save keeps the form open", async ({ page }) => {
  await open(page, "/measurements");
  await button(page, "הוספת מדידה").click();
  await page.getByLabel('משקל (ק"ג)').fill("80");
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await button(page, "שמירה").click();
  await expect(page.getByRole("alert").filter({ hasText: "השמירה במכשיר נכשלה" })).toBeVisible();
  await expect(page.getByLabel('משקל (ק"ג)')).toHaveValue("80");
});

for (const theme of ["light", "dark"]) {
  test(`fits 360px, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 1100 });
    const long = [
      ...HISTORY,
      entry("2025-10-10", { weightKg: 104.25, waistCm: 110.5, chestCm: 118.5, armsCm: 41.5, thighsCm: 64.5 }),
    ];
    await open(page, "/measurements", { [KEY]: long, "yfos:settings": { theme } });
    const fits = () =>
      page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await button(page, "הכל").click();
    await page.screenshot({ path: `qa/screens/body-${theme}.png`, animations: "disabled" });
    expect(await fits()).toBeLessThanOrEqual(1);
    await button(page, "הוספת מדידה").click();
    await page.getByLabel('חזה (ס"מ)').fill("5");
    await page.screenshot({ path: `qa/screens/body-form-${theme}.png`, animations: "disabled" });
    expect(await fits()).toBeLessThanOrEqual(1);
  });
}
