import { test, expect, type Page } from "@playwright/test";
import type { SetEntry, WorkoutSession } from "../lib/fitness-types";
import {
  exerciseBest,
  exerciseSessions,
  rangeStart,
  sessionsInRange,
  weightPoints,
} from "../lib/exercise-history";
import { seedWelcomeSeen } from "./fixtures";

// Exercise performance history (docs/EXERCISE_HISTORY.md), with a fixed clock.
const NOW = new Date(2026, 11, 23, 10, 0, 0);

/** [weight, reps, completed]; an undefined mark is a legacy set. */
type Row = [number, number, boolean?];
const sets = (rows: Row[]): SetEntry[] =>
  rows.map(([weightKg, reps, completed], i) => ({
    setNumber: i + 1,
    weightKg,
    reps,
    completed: completed as boolean,
  }));
const workout = (date: string, exerciseId: string, rows: Row[]): WorkoutSession => ({
  id: `w-${date}-${exerciseId}`,
  date,
  title: `אימון ${date}`,
  muscleGroups: ["chest"],
  exercises: [{ exerciseId, sets: sets(rows) }],
});

// Newest first, as the store returns them.
const HISTORY = [
  // Planned and unmarked sets only: not a session.
  workout("2026-12-22", "bench-press", [[200, 5, false], [190, 5]]),
  workout("2026-12-20", "bench-press", [[60, 8, true], [120, 1, false], [62.5, 6, true]]),
  workout("2026-11-23", "bench-press", [[57.5, 8, true]]),
  workout("2026-11-22", "bench-press", [[55, 8, true]]),
  workout("2026-09-23", "bench-press", [[50, 10, true]]),
  workout("2026-01-05", "bench-press", [[70, 3, true]]),
  workout("2026-12-19", "pull-ups", [[0, 9, true], [0, 12, true], [0, 20, false]]),
  workout("2026-12-18", "squat", [[80, 5, false]]),
  workout("2026-12-17", "retired-exercise", [[30, 10, true]]),
];

test("only completed sets make sessions, records and chart points", () => {
  const sessions = exerciseSessions(HISTORY, "bench-press");
  expect(sessions.map((s) => s.date)).toEqual([
    "2026-12-20", "2026-11-23", "2026-11-22", "2026-09-23", "2026-01-05",
  ]);
  expect(sessions[0].sets.map((s) => s.setNumber)).toEqual([1, 3]);
  expect(sessions[0].metrics).toMatchObject({ sets: 2, reps: 14, volumeKg: 855 });
  expect(exerciseBest(HISTORY, "bench-press")).toEqual({
    weightKg: 70, reps: 3, date: "2026-01-05",
  });
  expect(exerciseBest(HISTORY, "pull-ups")).toEqual({
    weightKg: 0, reps: 12, date: "2026-12-19",
  });
  expect(exerciseBest(HISTORY, "squat")).toBeNull();
  expect(weightPoints(sessions).map((p) => p.weightKg)).toEqual([70, 50, 55, 57.5, 62.5]);
  expect(weightPoints(exerciseSessions(HISTORY, "pull-ups"))).toEqual([]);

  const sameDay = [
    workout("2026-12-01", "squat", [[80, 5, true]]),
    workout("2026-12-01", "squat", [[90, 3, true]]),
  ];
  expect(weightPoints(exerciseSessions(sameDay, "squat"))).toEqual([
    { date: "2026-12-01", weightKg: 90, reps: 3 },
  ]);
});

test("with equal weight, more reps win; an equal set keeps the first date", () => {
  // Newest first, as stored workouts are read.
  const history = [
    workout("2026-12-04", "squat", [[80, 10, true]]),
    workout("2026-12-03", "squat", [[80, 3, true], [80, 6, true], [80, 12, false]]),
    workout("2026-12-02", "squat", [[80, 10, true], [75, 15, true]]),
    workout("2026-12-01", "squat", [[80, 8, true]]),
  ];
  const best = { weightKg: 80, reps: 10, date: "2026-12-02" };
  expect(exerciseBest(history, "squat")).toEqual(best);
  expect(exerciseBest([...history].reverse(), "squat")).toEqual(best);
  // More weight still beats more reps.
  const heavier = workout("2026-12-05", "squat", [[82.5, 1, true]]);
  expect(exerciseBest([heavier, ...history], "squat")).toMatchObject({ weightKg: 82.5, reps: 1 });
  expect(weightPoints(exerciseSessions(history, "squat")).map((p) => p.reps)).toEqual([8, 10, 6, 10]);
});

test("ranges start on the same day of the month, inclusive", () => {
  const count = (range: "1m" | "3m" | "all") =>
    sessionsInRange(exerciseSessions(HISTORY, "bench-press"), range, NOW).length;
  expect([count("1m"), count("3m"), count("all")]).toEqual([2, 4, 5]);
  expect(rangeStart("1m", new Date(2026, 2, 31))).toBe("2026-02-28");
  expect(rangeStart("3m", new Date(2027, 1, 10))).toBe("2026-11-10");
  expect(rangeStart("all", NOW)).toBeNull();
});

async function open(page: Page, path: string, extra: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(NOW);
  await seedWelcomeSeen(page);
  await page.addInitScript(
    (data) => {
      for (const [k, v] of Object.entries(data)) localStorage.setItem(k, JSON.stringify(v));
    },
    { "yfos:workouts": HISTORY, ...extra },
  );
  await page.goto(path);
}

test("opens from the library; filters, chart and history agree", async ({ page }) => {
  await open(page, "/exercises");
  const card = page.getByRole("button", { name: "Bench Press" }).first();
  await card.click();
  await page.locator('a[href="/exercises/bench-press"]').click();
  await expect(page).toHaveURL(/\/exercises\/bench-press$/);

  const summary = page.getByTestId("exercise-summary");
  await expect(summary).toContainText('62.5 ק"ג × 6');
  await expect(summary).toContainText('70 ק"ג × 3');
  await expect(summary).toContainText("אימונים עם סטים שבוצעו5");

  const sessions = page.getByTestId("exercise-session");
  const totals = page.getByTestId("exercise-range-totals");
  await expect(sessions).toHaveCount(4);
  await page.getByRole("button", { name: "חודש אחרון" }).click();
  await expect(sessions).toHaveCount(2);
  await expect(totals).toHaveText('2 אימונים · 3 סטים · 22 חזרות · נפח 1,315 ק"ג');
  await expect(sessions.first()).toContainText("סט 3");
  await expect(sessions.first()).not.toContainText("120");
  await expect(sessions.first()).toContainText('2 סטים · 14 חזרות · נפח 855 ק"ג');
  // The record is all-time whatever the filter.
  await expect(summary).toContainText('70 ק"ג × 3');

  await page.getByRole("button", { name: "הכל", exact: true }).click();
  await expect(sessions).toHaveCount(5);
  const value = page.getByTestId("weight-chart-value");
  await expect(value).toContainText('62.5 ק"ג × 6');
  const chart = page.getByTestId("weight-chart");
  // Five days, but only the last three are close enough to connect.
  await expect(chart.locator("circle")).toHaveCount(5);
  await expect(chart.locator("[data-part=area]")).toHaveCount(1);
  await expect(page.getByText("הקו נקטע בהפסקות של יותר מ־4 שבועות.")).toBeVisible();
  await chart.press("ArrowRight");
  await expect(value).toContainText('57.5 ק"ג × 8');
  // The oldest day is on the right.
  const box = (await chart.boundingBox())!;
  await chart.click({ position: { x: box.width * 0.85, y: box.height / 2 } });
  await expect(value).toContainText('70 ק"ג × 3');

  // Read-only.
  expect(await page.evaluate(() => localStorage.getItem("yfos:workouts"))).toBe(
    JSON.stringify(HISTORY),
  );
  await page.getByRole("link", { name: "חזרה לתרגילים" }).click();
  await expect(page).toHaveURL(/\/exercises$/);
});

test("opens from Progress and returns there, also for a retired exercise", async ({ page }) => {
  await open(page, "/progress");
  await page.locator('a[href^="/exercises/bench-press"]').click();
  await expect(page.getByTestId("exercise-summary")).toBeVisible();
  await page.getByRole("link", { name: "חזרה להתקדמות" }).click();
  await expect(page).toHaveURL(/\/progress$/);
  await page.locator('a[href^="/exercises/retired-exercise"]').click();
  await expect(page.getByTestId("exercise-summary")).toContainText('30 ק"ג × 10');
});

test("empty states say what is missing", async ({ page }) => {
  await open(page, "/exercises/plank");
  await expect(page.getByText("אין עדיין היסטוריה לתרגיל")).toBeVisible();
  await page.goto("/exercises/squat");
  await expect(page.getByText("אין עדיין סטים שבוצעו")).toBeVisible();
  await page.goto("/exercises/pull-ups");
  await expect(page.getByTestId("exercise-summary")).toContainText("12 חזרות");
  await expect(page.getByText("אין גרף משקל")).toBeVisible();
  await open(page, "/exercises/bench-press", { "yfos:workouts": HISTORY.slice(5) });
  await expect(page.getByText("אין סטים שבוצעו בתקופה הזו")).toBeVisible();
  await page.getByRole("button", { name: "הכל", exact: true }).click();
  await expect(page.getByTestId("exercise-session")).toHaveCount(1);
  await expect(page.getByTestId("weight-chart")).toBeVisible();
});

test("fits 360px in both themes", async ({ page }) => {
  for (const theme of ["light", "dark"]) {
    await page.setViewportSize({ width: 360, height: 1500 });
    await open(page, "/exercises/bench-press", { "yfos:settings": { theme } });
    await page.getByRole("button", { name: "הכל", exact: true }).click();
    await expect(page.getByTestId("weight-chart")).toBeVisible();
    await page.screenshot({
      path: `qa/screens/exercise-history-${theme}.png`,
      animations: "disabled",
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
  }
});
