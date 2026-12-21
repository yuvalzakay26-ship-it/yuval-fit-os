import { test, expect, type Page } from "@playwright/test";
import type { WorkoutSession } from "../lib/fitness-types";
import { comparisonWeek, muscleRows, muscleWeek } from "../lib/muscle-analytics";
import { seedWelcomeSeen } from "./fixtures";

// Muscle group analytics (docs/MUSCLE_ANALYTICS.md). The clock is fixed to Wednesday
// 2026-12-23, so the week runs Sunday 20.12 – Saturday 26.12.
const NOW = new Date(2026, 11, 23, 10, 0, 0);

/** `done` completed sets, plus one planned and one without a mark. */
const entry = (exerciseId: string, done: number) => ({
  exerciseId,
  sets: [
    ...Array.from({ length: done }, () => true),
    false,
    undefined as unknown as boolean,
  ].map((completed, i) => ({ setNumber: i + 1, weightKg: 0, reps: 10, completed })),
});
const workout = (
  date: string,
  ...exercises: WorkoutSession["exercises"]
): WorkoutSession => ({
  id: `w-${date}`,
  date,
  title: "אימון",
  // Deliberately wrong: groups come from the exercises.
  muscleGroups: ["glutes"],
  exercises,
});

// lat-pulldown: back + biceps. pull-ups: back + biceps, core.
const HISTORY = [
  workout("2026-12-23", entry("lat-pulldown", 3), entry("pull-ups", 2)),
  workout("2026-12-20", entry("lat-pulldown", 1), entry("retired-exercise", 2)),
  workout("2026-12-15", entry("pull-ups", 4)),
];

test("each completed set counts once; secondary groups stay separate", () => {
  const week = muscleWeek(HISTORY, 0, NOW);
  expect(week).toMatchObject({ workouts: 2, totalSets: 8, unassigned: 2 });
  expect(week.groups.back).toMatchObject({ primary: 6, secondary: 0 });
  expect(week.groups.biceps).toMatchObject({ primary: 0, secondary: 6 });
  expect(week.groups.core).toMatchObject({ primary: 0, secondary: 2 });
  expect(week.groups.glutes).toMatchObject({ primary: 0, secondary: 0 });
  const primary = Object.values(week.groups).reduce((n, g) => n + g.primary, 0);
  expect(primary + week.unassigned).toBe(week.totalSets);

  const rows = muscleRows(week, comparisonWeek(HISTORY, 0, NOW));
  expect(rows.map((r) => [r.group, r.primary, r.previousPrimary])).toEqual([
    ["back", 6, 4],
    ["biceps", 0, 0],
    ["core", 0, 0],
  ]);
});

test("weeks run Sunday to Saturday, across years and clock changes", () => {
  const bounds = (offset: number, now: Date) => {
    const { start, end } = muscleWeek([], offset, now);
    return [start, end];
  };
  expect(bounds(0, NOW)).toEqual(["2026-12-20", "2026-12-26"]);
  expect(bounds(0, new Date(2026, 11, 20, 0, 0, 0))).toEqual(["2026-12-20", "2026-12-26"]);
  expect(bounds(0, new Date(2026, 11, 26, 23, 59, 59))).toEqual(["2026-12-20", "2026-12-26"]);
  expect(bounds(0, new Date(2026, 11, 27, 0, 0, 0))).toEqual(["2026-12-27", "2027-01-02"]);
  expect(bounds(-1, new Date(2027, 0, 3))).toEqual(["2026-12-27", "2027-01-02"]);
  // Israel's clocks change on 27.3 and 25.10.2026.
  expect(bounds(-1, new Date(2026, 2, 29, 0, 30))).toEqual(["2026-03-22", "2026-03-28"]);
  expect(bounds(-1, new Date(2026, 10, 1, 0, 30))).toEqual(["2026-10-25", "2026-10-31"]);

  const sets = (date: string, offset: number) =>
    muscleWeek([workout(date, entry("squat", 1))], offset, NOW).totalSets;
  expect([sets("2026-12-20", 0), sets("2026-12-26", 0)]).toEqual([1, 1]);
  expect([sets("2026-12-19", 0), sets("2026-12-27", 0)]).toEqual([0, 0]);
  expect(sets("2026-12-19", -1)).toBe(1);
});

test("the current week is compared with the same days, past weeks in full", () => {
  const history = [
    workout("2026-12-17", entry("squat", 8)), // Thursday
    workout("2026-12-16", entry("squat", 3)), // Wednesday
    workout("2026-12-13", entry("squat", 1)), // Sunday
    workout("2026-12-12", entry("squat", 5)), // Saturday
  ];
  const compared = (offset: number, now: Date) => {
    const { start, end, totalSets } = comparisonWeek(history, offset, now);
    return [start, end, totalSets];
  };
  expect(compared(0, NOW)).toEqual(["2026-12-13", "2026-12-16", 4]);
  expect(compared(0, new Date(2026, 11, 20))).toEqual(["2026-12-13", "2026-12-13", 1]);
  expect(compared(0, new Date(2026, 11, 26, 23, 59))).toEqual(["2026-12-13", "2026-12-19", 12]);
  expect(compared(-1, NOW)).toEqual(["2026-12-06", "2026-12-12", 5]);
});

test("the card compares partial and full weeks accordingly", async ({ page }) => {
  const card = await open(page, [
    workout("2026-12-22", entry("squat", 3)),
    workout("2026-12-18", entry("squat", 9)),
    workout("2026-12-14", entry("squat", 2)),
    workout("2026-12-12", entry("squat", 5)),
  ]);
  await expect(card).toContainText("3 סטים שבוצעו · 1 יותר מאשר באותם ימים בשבוע שעבר (2)");
  await expect(card.locator("[data-muscle=legs]")).toContainText("1 יותר");
  await card.getByRole("button", { name: "השבוע הקודם" }).click();
  await expect(card).toContainText("11 סטים שבוצעו · 6 יותר מאשר בשבוע שלפניו (5)");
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
  return page.getByTestId("muscle-analytics");
}

test("the card shows counts, compares weeks and navigates", async ({ page }) => {
  const card = await open(page, HISTORY);
  await expect(card).toContainText("20.12 – 26.12");
  await expect(card).toContainText("8 סטים שבוצעו · 4 יותר מאשר באותם ימים בשבוע שעבר (4)");
  await expect(card.locator("[data-muscle=back]")).toContainText("6 סטים");
  await expect(card.locator("[data-muscle=back]")).toContainText("2 יותר");
  await expect(card.locator("[data-muscle=biceps]")).toContainText("0 סטים");
  await expect(card.locator("[data-muscle=biceps]")).toContainText("6 כמשני");
  await expect(card).toContainText("2 סטים מתרגילים שאינם בספרייה");
  await expect(card.getByRole("button", { name: "השבוע הבא" })).toBeDisabled();

  await card.getByRole("button", { name: "השבוע הקודם" }).click();
  await expect(card).toContainText("שבוע שעבר");
  await expect(card).toContainText("13.12 – 19.12");
  await expect(card).toContainText("4 סטים שבוצעו · אין סטים להשוואה");
  await expect(card.getByRole("button", { name: "השבוע הקודם" })).toBeDisabled();
  await card.getByRole("button", { name: "השבוע הבא" }).click();
  await expect(card).toContainText("20.12 – 26.12");
  // Read-only.
  expect(await page.evaluate(() => localStorage.getItem("yfos:workouts"))).toBe(
    JSON.stringify(HISTORY),
  );
});

test("empty states say what is actually missing", async ({ page }) => {
  const water = {
    "yfos:water-logs:v1": [{ date: "2026-12-23", totalMl: 500, entries: [] }],
  };
  const card = await open(page, [], water);
  await expect(card).toContainText("עדיין אין אימונים שמורים");
  await open(page, [HISTORY[2]]);
  await expect(card).toContainText("לא נשמרו אימונים בשבוע הזה");
  await expect(card).toContainText("באותם ימים בשבוע שעבר: 4 סטים");
  await open(page, [workout("2026-12-22", entry("squat", 0))]);
  await expect(card).toContainText("אין סטים שסומנו כבוצעו בשבוע הזה");
});

test("the card fits 360px in both themes", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const history = [
    ...HISTORY,
    workout("2026-12-22", entry("bench-press", 12), entry("squat", 9)),
  ];
  for (const theme of ["light", "dark"]) {
    const card = await open(page, history, { "yfos:settings": { theme } });
    await expect(card).toBeVisible();
    // Tall enough that the fixed header and nav don't cover the card.
    await page.setViewportSize({ width: 360, height: 1400 });
    await card.screenshot({ path: `qa/screens/muscles-${theme}.png`, animations: "disabled" });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
  }
});
