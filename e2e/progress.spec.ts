import { test, expect, type Page } from "@playwright/test";
import { monotoneSegments } from "../lib/chart";
import type { FoodLog, WorkoutSession } from "../lib/fitness-types";
import { entryValue } from "../lib/food-values";
import { nutritionTrend } from "../lib/nutrition-trends";
import { progressTrend } from "../lib/progress-trends";
import { seedWelcomeSeen } from "./fixtures";

// Progress charts (docs/PROGRESS.md). The clock is fixed to Wednesday 2026-12-23.
const NOW = new Date(2026, 11, 23, 10, 0, 0);

/** `done` completed sets of 50 kg × 10, plus a planned one and one without a mark. */
const workout = (date: string, done: number, exerciseId = "bench-press"): WorkoutSession => ({
  id: `w-${date}`,
  date,
  title: "אימון",
  muscleGroups: ["chest"],
  exercises: [
    {
      exerciseId,
      sets: [...Array.from({ length: done }, () => true), false, undefined as unknown as boolean].map(
        (completed, i) => ({ setNumber: i + 1, weightKg: 50, reps: 10, completed }),
      ),
    },
  ],
});

const HISTORY = [
  workout("2026-12-22", 4),
  workout("2026-12-20", 3, "squat"),
  workout("2026-12-17", 9), // Thursday: outside the "same days" of last week
  workout("2026-12-14", 2),
  workout("2026-11-10", 5),
];

test("totals count completed sets and compare the same days", () => {
  expect(progressTrend(HISTORY, "week", NOW)).toMatchObject({
    start: "2026-12-20",
    end: "2026-12-23",
    workouts: 2,
    sets: 7,
    volumeKg: 3500,
    previous: { start: "2026-12-13", end: "2026-12-16", workouts: 1, sets: 2, volumeKg: 1000 },
  });
  expect(progressTrend(HISTORY, "month", NOW)).toMatchObject({
    start: "2026-11-22",
    workouts: 4,
    sets: 18,
    previous: { start: "2026-10-18", end: "2026-11-18", workouts: 1, sets: 5 },
  });
  expect(progressTrend(HISTORY, "3m", NOW)).toMatchObject({ start: "2026-09-20", workouts: 5 });
  expect(progressTrend(HISTORY, "all", NOW)).toMatchObject({
    start: "2026-11-10",
    workouts: 5,
    sets: 23,
    step: "week",
    previous: null,
  });
});

test("buckets add up, and missing data is not zero", () => {
  for (const range of ["week", "month", "3m", "all"] as const) {
    const { buckets, sets } = progressTrend(HISTORY, range, NOW);
    expect(buckets.reduce((n, b) => n + b.sets, 0)).toBe(sets);
    expect(buckets.filter((b) => b.open)).toHaveLength(1);
  }
  const states = (range: "week" | "3m") =>
    progressTrend(HISTORY, range, NOW).buckets.map((b) => b.state);
  expect(states("week")).toEqual([...Array(4).fill("tracked"), ...Array(3).fill("future")]);
  expect(states("3m")).toEqual([...Array(7).fill("before"), ...Array(7).fill("tracked")]);
  // Long histories use months, then years. Israel's clocks change on 25.10.2026.
  const step = (first: string) => progressTrend([workout(first, 1)], "all", NOW);
  expect(step("2026-01-31").buckets.map((b) => b.start.slice(5))).toHaveLength(12);
  expect(step("2020-05-05").step).toBe("year");
  expect(
    progressTrend(HISTORY, "month", new Date(2026, 9, 31)).buckets.map((b) => b.start),
  ).toEqual(["2026-09-27", "2026-10-04", "2026-10-11", "2026-10-18", "2026-10-25"]);
  expect(progressTrend([], "all", NOW)).toMatchObject({ workouts: 0, firstDate: null });
});

test("the smooth line never leaves the range of the values it connects", () => {
  // Right to left, with a peak, a plateau and a steep rise.
  const ys = [140, 20, 20, 135, 130, 10];
  const segments = monotoneSegments(ys.map((y, i) => [300 - i * 50, y]));
  expect(segments).toHaveLength(ys.length - 1);
  segments.forEach((segment, i) => {
    const [, y1, , y2, , y3] = segment.slice(1).split(/[ ,]/).map(Number);
    expect(y3).toBe(ys[i + 1]);
    for (const y of [y1, y2]) {
      expect(y).toBeGreaterThanOrEqual(Math.min(ys[i], ys[i + 1]));
      expect(y).toBeLessThanOrEqual(Math.max(ys[i], ys[i + 1]));
    }
  });
});

test("a single period is a dot, without a line or area", async ({ page }) => {
  await open(page, [workout("2026-12-22", 3)]);
  const chart = page.getByTestId("trend-chart");
  await expect(chart.locator("circle")).toHaveCount(1);
  await expect(chart.locator("[data-part]")).toHaveCount(0);
});

async function open(page: Page, workouts: unknown[], extra: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(NOW);
  await seedWelcomeSeen(page);
  await page.addInitScript(
    (data) => {
      for (const [k, v] of Object.entries(data)) localStorage.setItem(k, JSON.stringify(v));
    },
    { "yfos:workouts": workouts, ...extra },
  );
  await page.goto("/progress");
  return page.getByTestId("progress-trend");
}

test("ranges, metrics and the chart are interactive and read-only", async ({ page }) => {
  const card = await open(page, HISTORY);
  const value = page.getByTestId("trend-chart-value");
  const chart = page.getByTestId("trend-chart");
  const comparison = page.getByTestId("trend-comparison");
  await expect(card.locator("[data-metric=sets]")).toContainText("18");
  // Saving started during the previous period, so no change is claimed.
  await expect(card.locator("[data-metric=workouts]")).not.toContainText("+");
  await expect(comparison).toContainText("התיעוד התחיל ב־10.11");
  await expect(value).toContainText("2 אימונים");
  await expect(value).toContainText("עד היום");

  await page.getByRole("button", { name: "שבוע", exact: true }).click();
  await card.locator("[data-metric=sets]").click();
  await expect(card.locator("[data-metric=sets]")).toContainText("+5");
  await expect(comparison).toContainText("לעומת 2 סטים ב־13.12 – 16.12");
  await expect(value).toContainText("0 סטים");
  await chart.press("ArrowRight");
  await expect(value).toContainText("4 סטים");
  // The oldest day is on the right.
  const box = (await chart.boundingBox())!;
  await chart.click({ position: { x: box.width * 0.8, y: box.height / 2 } });
  await expect(value).toContainText("3 סטים");

  await card.locator("[data-metric=volumeKg]").click();
  await expect(chart.locator("[data-part=area]")).toHaveCount(1);
  await expect(card.locator("[data-metric=volumeKg]")).toContainText("+250%");
  await page.getByRole("button", { name: "הכל", exact: true }).click();
  await expect(comparison).toContainText("מאז האימון הראשון שהושלם, 10.11");
  expect(await page.evaluate(() => localStorage.getItem("yfos:workouts"))).toBe(
    JSON.stringify(HISTORY),
  );
});

test("missing data is named, and other metrics stay available", async ({ page }) => {
  const card = await open(page, [workout("2026-12-22", 0), workout("2026-11-10", 2)], {
    "yfos:personal-profile:v1": { weightKg: "72", heightCm: "178", updatedAt: "2026-12-01" },
    "yfos:water-logs:v1": [{ date: "2026-12-23", totalMl: 1500, entries: [] }],
  });
  await expect(page.getByTestId("trend-comparison")).toContainText("לעומת אימון אחד");
  // Saved without completed sets: not a workout that was done.
  await expect(card.locator("[data-metric=workouts]")).toContainText("0");
  await expect(page.getByTestId("last-workout-summary")).toContainText("1,000");
  await card.locator("[data-metric=sets]").click();
  await expect(card).toContainText("אין אימונים עם סטים שסומנו כבוצעו בתקופה הזו");
  await expect(page.getByTestId("trend-chart")).toHaveCount(0);
  const habits = page.getByTestId("progress-habits");
  await expect(habits).toContainText("היום 1.5 ליטר");
  await expect(habits).toContainText("עדיין לא נרשמו ארוחות");
  await expect(habits).toContainText('משקל 72 ק"ג · גובה 178 ס"מ');
});

const food = (date: string, values: Partial<FoodLog> = {}): FoodLog => ({
  id: `f-${date}-${JSON.stringify(values)}`,
  date,
  mealType: "lunch",
  foodName: "אוכל",
  quantityText: "מנה",
  protein: 0,
  carbs: 0,
  fat: 0,
  ...values,
});

const FOOD = [
  food("2026-12-23", { calories: 300, protein: 30 }), // today, still open
  food("2026-12-22", { calories: 1500, protein: 100, fat: 50 }),
  food("2026-12-22", { calories: 500, protein: 20 }),
  food("2026-12-21", { calories: 0 }), // a genuine zero
  // 2026-12-20: nothing logged
  food("2026-12-10", { calories: 1000, protein: 60 }),
  food("2026-12-10"), // logged without values
  food("2026-12-08"),
  food("2026-08-01", { protein: 90 }), // calories never entered
];

test("nutrition averages use logged days; missing, unknown and zero differ", () => {
  expect(entryValue(food("x"), "protein")).toBeNull();
  expect(entryValue(food("x", { calories: 200 }), "protein")).toBeNull();
  expect(entryValue(food("x", { calories: 0 }), "protein")).toBe(0);
  expect(entryValue(food("x", { protein: 5 }), "carbs")).toBe(0);
  expect(entryValue(food("x", { protein: 5 }), "calories")).toBeNull();
  // Older saved values held 0 for calories that weren't entered.
  expect(entryValue(food("x", { calories: 0, protein: 30 }), "calories")).toBeNull();
  expect(entryValue(food("x", { calories: 0, carbs: 100, sourceFoodId: "cfood-1" }), "calories")).toBe(0);
  expect(entryValue(food("x", { calories: 230, sourceFoodId: "barcode-1" }), "protein")).toBe(0);

  const week = nutritionTrend(FOOD, "week", NOW);
  expect(week).toMatchObject({ start: "2026-12-20", totalDays: 4, loggedDays: 3, todayLogged: true });
  expect(week.points.calories.map((p) => p.value)).toEqual([null, 0, 2000, 300, null, null, null]);
  expect(week.points.calories.map((p) => p.open)).toEqual([false, false, false, true, false, false, false]);
  // Today isn't over, so it isn't averaged.
  expect(week.averages).toEqual({ calories: 1000, protein: 60, carbs: 0, fat: 25 });

  const month = nutritionTrend(FOOD, "month", NOW);
  expect(month).toMatchObject({ start: "2026-11-22", step: "day", totalDays: 32, loggedDays: 5 });
  // 8.12 has no values at all: a logged day, but not a zero in the average.
  expect(month.averages).toMatchObject({ calories: 1000, protein: 60 });
  expect(month.incompleteDays.calories).toBe(2);

  expect(nutritionTrend(FOOD, "all", NOW)).toMatchObject({ start: "2026-08-01", step: "day", loggedDays: 6 });
  // Long histories average the logged days of each week.
  const long = nutritionTrend([...FOOD, food("2025-12-01", { calories: 900 })], "all", NOW);
  expect(long.step).toBe("week");
  expect(long.points.calories.at(-1)).toMatchObject({ start: "2026-12-20", end: "2026-12-23", value: 1000, days: 2, open: true });
  expect(long.points.calories.filter((p) => p.value !== null)).toHaveLength(3);
  expect(nutritionTrend([], "all", NOW)).toMatchObject({ totalDays: 1, loggedDays: 0 });
});

test("the nutrition trend follows the period and names what is missing", async ({ page }) => {
  await open(page, HISTORY, { "yfos:foodLogs": FOOD });
  const card = page.getByTestId("nutrition-trend");
  const chart = page.getByTestId("nutrition-chart");
  const value = page.getByTestId("nutrition-chart-value");
  await expect(page.getByTestId("logged-days")).toHaveText("5 מתוך 32 ימים מתועדים");
  await expect(page.getByTestId("nutrition-notes")).toContainText("ב־2 ימים יש מאכלים בלי ערך של קלוריות");
  await expect(value).toContainText("300 קל׳23.12 · עד עכשיו");

  await page.getByRole("button", { name: "שבוע", exact: true }).click();
  await expect(page.getByTestId("logged-days")).toHaveText("3 מתוך 4 ימים מתועדים");
  await expect(card.locator("[data-metric=calories]")).toContainText("1,000");
  await expect(chart.locator("circle")).toHaveCount(3);
  await chart.press("Home");
  await expect(value).toContainText("0 קל׳21.12");
  await card.locator("[data-metric=protein]").click();
  await chart.press("ArrowLeft");
  await expect(value).toContainText("120 ג׳22.12");
  expect(await page.evaluate(() => localStorage.getItem("yfos:foodLogs"))).toBe(JSON.stringify(FOOD));
});

test("a workout without completed sets isn't counted, and stays saved", () => {
  const history = [workout("2026-12-22", 0), workout("2026-12-21", 1), workout("2026-10-01", 0)];
  const before = structuredClone(history);
  expect(progressTrend(history, "week", NOW)).toMatchObject({ workouts: 1, sets: 1 });
  expect(progressTrend(history, "all", NOW)).toMatchObject({ workouts: 1, firstDate: "2026-12-21" });
  expect(history).toEqual(before);
});

test("both protein averages agree in every period", async ({ page }) => {
  await open(page, HISTORY, { "yfos:foodLogs": FOOD });
  const habits = page.getByTestId("progress-habits");
  const average = page.getByTestId("nutrition-trend").locator("[data-metric=protein]");
  for (const [range, grams, period] of [
    ["שבוע", 60, "20.12 – 23.12"],
    ["חודש", 60, "22.11 – 23.12"],
    ["הכל", 68, "1.8 – 23.12"], // (120 + 0 + 60 + 90) / 4
  ] as const) {
    await page.getByRole("button", { name: range, exact: true }).click();
    await expect(average).toContainText(String(grams));
    await expect(habits).toContainText(`ממוצע ${grams} גרם חלבון ליום מתועד, ${period}`);
  }
});

test("an unfinished day alone has no average on either card", async ({ page }) => {
  await open(page, HISTORY, { "yfos:foodLogs": [FOOD[0]] });
  await expect(page.getByTestId("nutrition-trend").locator("[data-metric=protein]")).toContainText("—");
  await expect(page.getByTestId("progress-habits")).toContainText("אין עדיין ממוצע חלבון");
});

test("fits 360px in both themes", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 2000 });
  const history = Array.from({ length: 40 }, (_, i) => {
    const date = new Date(2026, 11, 22 - i * 3);
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return workout(iso, 12 + ((i * 7) % 9), ["bench-press", "squat", "lat-pulldown"][i % 3]);
  });
  for (const theme of ["light", "dark"]) {
    const card = await open(page, history, {
      "yfos:settings": { theme, bodyWeightKg: 70 },
      "yfos:foodLogs": Array.from({ length: 60 }, (_, i) => i)
        .filter((i) => i % 9 !== 4 && i % 13 !== 6)
        .map((i) => {
          const date = new Date(2026, 11, 23 - i);
          const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
          return food(iso, { calories: 1700 + ((i * 137) % 700), protein: 110 + ((i * 17) % 50), carbs: 180, fat: 60 });
        }),
      "yfos:water-logs:v1": [{ date: "2026-12-22", totalMl: 1500, entries: [] }],
      "yfos:gym-visits:v1": [
        {
          id: "v1",
          startedAt: "2026-12-22T08:00:00.000Z",
          endedAt: "2026-12-22T09:20:00.000Z",
          durationMs: 4_800_000,
          createdAt: "2026-12-22T09:20:00.000Z",
        },
      ],
    });
    await page.screenshot({ path: `qa/screens/progress-${theme}.png`, animations: "disabled" });
    await page.getByTestId("nutrition-trend").screenshot({ path: `qa/screens/progress-nutrition-${theme}.png`, animations: "disabled" });
    await page.getByRole("button", { name: "3 חודשים" }).click();
    await card.locator("[data-metric=volumeKg]").click();
    await card.screenshot({ path: `qa/screens/progress-volume-${theme}.png`, animations: "disabled" });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
  }
});
