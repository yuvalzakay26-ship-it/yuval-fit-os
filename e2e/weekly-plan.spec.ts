import { test, expect, type Page } from "@playwright/test";
import type { WeeklyPlan, WorkoutSession, WorkoutTemplate } from "../lib/fitness-types";
import { buildPlanWeek, sanitizeWeeklyPlan } from "../lib/weekly-plan";
import { finishWorkout, markFirstSet, seedWelcomeSeen } from "./fixtures";

// Weekly training plan V1 (docs/WEEKLY_PLAN.md), :3939 server. The clock is fixed
// to Wednesday 2026-12-23, so the week runs Sunday 20.12 – Saturday 26.12.
const NOW = new Date(2026, 11, 23, 10, 0, 0);
const PLAN_KEY = "yfos:weekly-plan:v1";

const template = (id: string, title: string): WorkoutTemplate => ({
  id,
  title,
  muscleGroups: ["back"],
  exerciseIds: ["lat-pulldown"],
  defaultSetCount: 2,
  createdAt: "2026-06-01T08:00:00.000Z",
});
const A = template("tpl-a", "אימון גב");
const B = template("tpl-b", "אימון רגליים");

const session = (id: string, date: string, templateId?: string): WorkoutSession => ({
  id,
  date,
  title: "אימון שנשמר",
  muscleGroups: ["back"],
  exercises: [
    {
      exerciseId: "lat-pulldown",
      sets: [{ setNumber: 1, weightKg: 40, reps: 10, completed: true }],
    },
  ],
  templateId,
});
/** Saved, but no set was marked as done. */
const notDone = (s: WorkoutSession): WorkoutSession => ({
  ...s,
  exercises: s.exercises.map((e) => ({
    ...e,
    sets: e.sets.map((set) => ({ ...set, completed: false })),
  })),
});
const plan = (days: Record<number, WorkoutTemplate | "rest">): WeeklyPlan => ({
  version: 1,
  days: Object.fromEntries(
    Object.entries(days).map(([k, v]) => [
      k,
      v === "rest"
        ? { type: "rest" }
        : { type: "workout", templateId: v.id, title: v.title },
    ]),
  ),
});

async function seed(page: Page, entries: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(NOW);
  await seedWelcomeSeen(page);
  await page.addInitScript(
    (data) => {
      // Once per tab, so reloads see what the app itself wrote.
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      for (const [key, value] of Object.entries(data)) {
        localStorage.setItem(key, JSON.stringify(value));
      }
    },
    { "yfos:workout-templates:v1": [A, B], ...entries },
  );
}
const read = (page: Page, key: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), key);
const day = (page: Page, name: RegExp) => page.getByRole("button", { name });

/* ------------------------------ Matching ------------------------------ */

const doneDays = (p: WeeklyPlan, workouts: WorkoutSession[]) =>
  buildPlanWeek(p, [A, B], workouts, NOW)
    .days.filter((d) => d.session)
    .map((d) => d.weekday);

test("matching: exact day, make-ups, and no duplicate counting", () => {
  const p = plan({ 0: A, 2: A, 3: B, 5: B });
  // Exact date wins over an earlier missed day.
  expect(doneDays(p, [session("1", "2026-12-22", "tpl-a")])).toEqual([2]);
  // A later session makes up an earlier miss, never a future day.
  expect(doneDays(p, [session("1", "2026-12-21", "tpl-a")])).toEqual([0]);
  expect(doneDays(p, [session("1", "2026-12-20", "tpl-b")])).toEqual([]);
  // The same template twice on one date counts once.
  const twice = [session("1", "2026-12-22", "tpl-a"), session("2", "2026-12-22", "tpl-a")];
  expect(doneDays(p, twice)).toEqual([2]);
  expect(buildPlanWeek(p, [A, B], twice, NOW)).toMatchObject({
    planned: 4,
    completed: 1,
    unplanned: 1,
  });
  // Free workouts and other weeks never count.
  expect(
    doneDays(p, [
      session("1", "2026-12-23"),
      session("2", "2026-12-19", "tpl-a"),
      session("3", "2026-12-27", "tpl-a"),
    ]),
  ).toEqual([]);
});

test("matching: a workout with no completed sets completes nothing", () => {
  const p = plan({ 0: A, 2: A });
  const empty = notDone(session("1", "2026-12-22", "tpl-a"));
  expect(doneDays(p, [empty])).toEqual([]);
  expect(doneDays(p, [{ ...empty, exercises: [] }])).toEqual([]);
  expect(buildPlanWeek(p, [A, B], [empty], NOW)).toMatchObject({ completed: 0, unplanned: 0 });
  // It doesn't take the place of a real one on the same date.
  expect(doneDays(p, [empty, session("2", "2026-12-22", "tpl-a")])).toEqual([2]);
});

test("a planned day stays open after saving a workout with no completed sets", async ({
  page,
}) => {
  await seed(page, {
    [PLAN_KEY]: plan({ 3: A }),
    "yfos:workouts": [notDone(session("w1", "2026-12-23", "tpl-a"))],
  });
  await page.goto("/workouts");
  await expect(day(page, /^רביעי, היום: אימון גב, מתוכנן/)).toBeVisible();
  await expect(page.getByText("0 מתוך 1 אימונים הושלמו השבוע")).toBeVisible();
  await page.goto("/");
  await expect(page.getByText(/מתוכנן להיום/)).toBeVisible();
});

test("matching: week bounds and malformed plans", () => {
  const { days } = buildPlanWeek(plan({}), [], [], NOW);
  expect([days[0].date, days[6].date]).toEqual(["2026-12-20", "2026-12-26"]);
  for (const bad of [null, "x", [], { days: 3 }, { days: { 0: null, 1: { type: "workout" }, 9: { type: "rest" } } }]) {
    expect(sanitizeWeeklyPlan(bad).days).toEqual({});
  }
});

/* ------------------------------ Scheduling ----------------------------- */

test("assign, reassign, rest and clear a day, persisted across reloads", async ({
  page,
}) => {
  await seed(page);
  await page.goto("/workouts");
  await page.getByRole("button", { name: "בנה תוכנית שבועית" }).click();

  await day(page, /^ראשון: ללא תכנון/).click();
  await page.getByRole("dialog").getByRole("button", { name: /אימון גב/ }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await day(page, /^שני: ללא תכנון/).click();
  await page.getByRole("dialog").getByRole("button", { name: "יום מנוחה" }).click();
  await expect(day(page, /^שני: מנוחה/)).toBeVisible();

  await page.reload();
  await day(page, /^ראשון: אימון גב, לא הושלם/).click();
  await page.getByRole("dialog").getByRole("button", { name: /אימון רגליים/ }).click();
  await expect(day(page, /^ראשון: אימון רגליים/)).toBeVisible();
  expect(await read(page, PLAN_KEY)).toEqual(plan({ 0: B, 1: "rest" }));

  await day(page, /^ראשון:/).click();
  await page.getByRole("dialog").getByRole("button", { name: "ללא תכנון" }).click();
  await expect(day(page, /^ראשון: ללא תכנון/)).toBeVisible();
  expect(await read(page, PLAN_KEY)).toEqual(plan({ 1: "rest" }));
});

test("renamed and deleted templates are handled, history is untouched", async ({
  page,
}) => {
  const history = [session("w1", "2026-12-20", "tpl-a")];
  await seed(page, {
    [PLAN_KEY]: plan({ 0: { ...A, title: "שם ישן" }, 4: A, 5: B }),
    "yfos:workouts": history,
  });
  await page.goto("/workouts");
  await expect(day(page, /^ראשון: אימון גב, הושלם/)).toBeVisible();
  await expect(page.getByText("1 מתוך 3 אימונים הושלמו השבוע")).toBeVisible();

  await page.getByRole("tab", { name: "תבניות" }).click();
  await page.getByRole("button", { name: "מחיקת תבנית: אימון גב" }).click();
  await page.getByRole("button", { name: "מחיקה", exact: true }).click();
  await page.getByRole("tab", { name: "השבוע שלי" }).click();
  await expect(day(page, /^חמישי: אימון גב, התבנית נמחקה/)).toBeVisible();
  // Done stays done; the day that can no longer be done isn't counted.
  await expect(day(page, /^ראשון: אימון גב, הושלם/)).toBeVisible();
  await expect(page.getByText("1 מתוך 2 אימונים הושלמו השבוע")).toBeVisible();
  expect(await read(page, "yfos:workouts")).toEqual(history);
});

/* ------------------------- Today → builder → done ---------------------- */

test("today's planned workout starts from the dashboard and completes once", async ({
  page,
}) => {
  await seed(page, { [PLAN_KEY]: plan({ 3: A }) });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "אימון גב" })).toBeVisible();
  await expect(page.getByText("מתוכנן להיום · 1 תרגילים")).toBeVisible();
  await page.getByRole("link", { name: /התחל אימון/ }).click();

  await expect(page.locator("#workout-title")).toHaveValue("אימון גב");
  await expect(page).toHaveURL(/\/workouts$/);

  // Interrupt and resume: the link to the plan must survive the draft.
  await expect
    .poll(async () => (await read(page, "yfos:active-workout-draft:v1"))?.templateId)
    .toBe("tpl-a");
  await page.reload();
  await page.getByRole("button", { name: /המשך אימון/ }).click();
  // Renaming the session doesn't break recognition.
  await page.locator("#workout-title").fill("שם אחר");
  await markFirstSet(page);
  await finishWorkout(page);

  await expect(day(page, /^רביעי, היום: אימון גב, הושלם/)).toBeVisible();
  await expect(page.getByText("1 מתוך 1 אימונים הושלמו השבוע")).toBeVisible();
  expect(await read(page, "yfos:workouts")).toMatchObject([
    { title: "שם אחר", date: "2026-12-23", templateId: "tpl-a" },
  ]);

  await page.goto("/");
  await expect(page.getByText("הושלם היום")).toBeVisible();
  await expect(page.getByRole("link", { name: /התחל אימון/ })).toHaveCount(0);
});

test("an unscheduled workout stays available and doesn't complete the plan", async ({
  page,
}) => {
  await seed(page, { [PLAN_KEY]: plan({ 3: A }) });
  await page.goto("/workouts?tab=templates");
  // The second template is B, which isn't planned.
  await page.getByRole("button", { name: /^התחל אימון:/ }).last().click();
  await markFirstSet(page);
  await finishWorkout(page);
  await expect(
    page.getByText("0 מתוך 1 אימונים הושלמו השבוע · 1 מחוץ לתוכנית"),
  ).toBeVisible();
  await page.goto("/");
  await expect(page.getByText(/מתוכנן להיום/)).toBeVisible();
});

test("a rest day shows on Today and still allows a workout", async ({ page }) => {
  await seed(page, { [PLAN_KEY]: plan({ 3: "rest" }) });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "יום מנוחה" })).toBeVisible();
  await page.getByRole("link", { name: /התחל אימון/ }).click();
  await expect(page.getByRole("region", { name: "אימון פעיל" })).toBeVisible();
});

/* ---------------------------- Backup/restore --------------------------- */

async function restore(page: Page, backup: unknown) {
  await page.goto("/backup");
  await page.locator('input[type="file"]').setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await page.getByRole("button", { name: "שחזר עכשיו" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /שחזר/ }).click();
  await page.getByRole("button", { name: "רענן עכשיו" }).click();
  await expect(page.getByText("הגיבוי שוחזר בהצלחה")).toHaveCount(0);
}

test("the plan round-trips through a backup, and older backups leave it alone", async ({
  page,
}) => {
  const original = plan({ 0: A, 3: B, 6: "rest" });
  await seed(page, { [PLAN_KEY]: original });
  await page.goto("/backup");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "ייצא גיבוי" }).click();
  const chunks: Buffer[] = [];
  for await (const chunk of await (await download).createReadStream()) {
    chunks.push(chunk as Buffer);
  }
  const backup = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  expect(backup.backupVersion).toBe(1);
  expect(backup.data.weeklyPlan).toEqual(original);

  await page.evaluate((k) => localStorage.removeItem(k), PLAN_KEY);
  await restore(page, backup);
  expect(await read(page, PLAN_KEY)).toEqual(original);

  delete backup.data.weeklyPlan;
  await restore(page, backup);
  expect(await read(page, PLAN_KEY)).toEqual(original);
  await page.goto("/workouts");
  await expect(day(page, /^שבת: מנוחה/)).toBeVisible();
});

/* -------------------------------- Layout ------------------------------- */

test("the plan and its sheet fit 360px in both themes", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await seed(page, {
    [PLAN_KEY]: plan({ 0: A, 1: "rest", 3: { ...B }, 5: A }),
    "yfos:workouts": [session("w1", "2026-12-20", "tpl-a")],
  });
  for (const theme of ["light", "dark"]) {
    await page.addInitScript((t) => {
      localStorage.setItem("yfos:settings", JSON.stringify({ theme: t }));
    }, theme);
    await page.goto("/");
    await expect(page.getByText(/מתוכנן להיום/)).toBeVisible();
    await page.screenshot({ path: `qa/screens/plan-today-${theme}.png` });
    await page.goto("/workouts");
    const card = page.getByRole("heading", { name: "תוכנית שבועית" });
    await card.scrollIntoViewIfNeeded();
    await card.evaluate((el) => el.scrollIntoView({ block: "start", behavior: "instant" }));
    await page.evaluate(() => window.scrollBy({ top: -90, behavior: "instant" }));
    await page.screenshot({ path: `qa/screens/plan-week-${theme}.png` });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
    await day(page, /^רביעי, היום/).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.screenshot({ path: `qa/screens/plan-sheet-${theme}.png` });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});
