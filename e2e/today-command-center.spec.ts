import { test, expect, type Page } from "@playwright/test";
import { seedWelcomeSeen as seedBase, todayISO } from "./fixtures";

// QA for the simplified Today dashboard (docs/TODAY_DASHBOARD.md), :3939 server.
// Water and supplement interactions on Today are pinned by water-goal-states,
// water-reset and supplement-celebration.

async function seed(page: Page, entries: Record<string, unknown>) {
  await seedBase(page);
  await page.addInitScript((data) => {
    for (const [key, value] of Object.entries(data)) {
      localStorage.setItem(key, JSON.stringify(value));
    }
  }, entries);
}

const DRAFT = {
  version: 1,
  updatedAt: new Date().toISOString(),
  title: "אימון בוקר",
  entries: [
    {
      exerciseId: "seed-ex-1",
      sets: [{ id: "s1", kg: 40, reps: 10, completed: false }],
    },
  ],
};

const WORKOUT = {
  id: "w1",
  date: todayISO(),
  title: "אימון גב",
  muscleGroups: ["back"],
  exercises: [
    { exerciseId: "lat-pulldown", sets: [{ setNumber: 1, weightKg: 40, reps: 10, completed: true }] },
  ],
};
const NOT_DONE = {
  ...WORKOUT,
  id: "w2",
  title: "אימון ריק",
  exercises: [
    { exerciseId: "lat-pulldown", sets: [{ setNumber: 1, weightKg: 40, reps: 10, completed: false }] },
  ],
};

test("a fresh day shows only nutrition, workout and water", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await seedBase(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("יובל");
  await expect(page.locator("main h2")).toHaveText(["תזונה", "אימון", "מים"]);
  // Exactly one entry point per action.
  await expect(page.locator('main a[href="/nutrition/add"]')).toHaveCount(1);
  await expect(page.locator('main a[href^="/workouts"]')).toHaveCount(1);
  await expect(
    page.locator('main a[href="/gym"], main a[href="/learn"], main a[href="/progress"]'),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("nutrition shows consumed and remaining, and links to food logging", async ({
  page,
}) => {
  await seed(page, {
    "yfos:settings": { theme: "light", calorieGoal: 2200, proteinGoal: 60 },
    "yfos:foodLogs": [
      {
        id: "f1",
        date: todayISO(),
        mealType: "lunch",
        foodName: "עוף ואורז",
        calories: 770,
        protein: 75,
        carbs: 80,
        fat: 15,
      },
    ],
  });
  await page.goto("/");
  await expect(page.getByText("770", { exact: true })).toBeVisible();
  await expect(page.getByText("נותרו 1,430 קל׳")).toBeVisible();
  await expect(page.getByText("75 מתוך 60 ג׳")).toBeVisible();
  await expect(page.getByText("15 ג׳ מעל היעד")).toBeVisible();
  await expect(page.getByText("80 ג׳", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "הוסף אוכל" }).click();
  await expect(page).toHaveURL(/\/nutrition\/add$/);
});

test("workout card starts a new workout when nothing was done", async ({ page }) => {
  await seedBase(page);
  await page.goto("/");
  await page.getByRole("link", { name: "התחל אימון", exact: true }).click();
  await expect(page).toHaveURL(/\/workouts\?new=1$/);
});

test("workout card shows today's completed workout", async ({ page }) => {
  await seed(page, { "yfos:workouts": [WORKOUT] });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "אימון גב" })).toBeVisible();
  await expect(page.getByText("הושלם היום")).toBeVisible();
});

test("a workout with no completed sets isn't shown as completed", async ({ page }) => {
  await seed(page, { "yfos:workouts": [{ ...WORKOUT, date: "2026-01-05" }, NOT_DONE] });
  await page.goto("/");
  await expect(page.getByText(/^אחרון: אימון גב/)).toBeVisible();
  await expect(page.getByText("הושלם היום")).toHaveCount(0);
  // It stays in the history, labelled.
  await page.goto("/workouts?tab=history");
  await expect(page.getByRole("button", { name: /אימון ריק.*אין סטים שסומנו כבוצעו/ })).toBeVisible();
});

test("an unsaved draft takes priority and can be resumed", async ({ page }) => {
  await seed(page, {
    "yfos:workouts": [WORKOUT],
    "yfos:active-workout-draft:v1": DRAFT,
  });
  await page.goto("/");
  await expect(page.getByText(/אימון בתהליך/)).toBeVisible();
  await page.getByRole("link", { name: "המשך אימון: אימון בוקר" }).click();
  await expect(page).toHaveURL(/\/workouts$/);
});

test("the water card uses the user's own presets", async ({ page }) => {
  await seed(page, {
    "yfos:settings": {
      theme: "light",
      waterGoalMl: 2000,
      waterPresets: [{ id: "p1", label: "ספל", amountMl: 250, icon: "cup" }],
    },
  });
  await page.goto("/");
  await page.getByRole("button", { name: /הוסף ספל/ }).click();
  // Litres and percentage agree: 0.25 of 2 litres is 12.5%, shown as 13%.
  await expect(page.getByText("0.25 מתוך 2 ליטר")).toBeVisible();
  await expect(page.getByText("13%", { exact: true })).toBeVisible();
});

test("gym attendance history survives and stays reachable", async ({ page }) => {
  const visits = [
    {
      id: "visit-1",
      startedAt: `${todayISO()}T08:00:00.000Z`,
      endedAt: `${todayISO()}T09:00:00.000Z`,
      durationMs: 3_600_000,
      createdAt: `${todayISO()}T08:00:00.000Z`,
    },
  ];
  await seed(page, { "yfos:gym-visits:v1": visits });
  await page.goto("/");
  await expect(page.getByRole("link", { name: "הוסף אוכל" })).toBeVisible();
  await page.goto("/gym");
  await expect(page.getByText("כבר נשמר ביקור במכון היום")).toBeVisible();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("yfos:gym-visits:v1")!)),
  ).toEqual(visits);
});
