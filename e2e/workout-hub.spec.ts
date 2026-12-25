import { test, expect, type Page } from "@playwright/test";
import { finishWorkout, markFirstSet, seedWelcomeSeen as seedBase } from "./fixtures";

// The tabbed workout hub (docs/WORKOUT_HUB.md): navigation between the tabs and
// every action reachable from them. Planning itself is in weekly-plan.spec.ts.

const TEMPLATES = [
  {
    id: "tpl-back",
    title: "אימון גב",
    muscleGroups: ["back", "biceps"],
    exerciseIds: ["lat-pulldown"],
    defaultSetCount: 3,
    createdAt: "2026-06-01T08:00:00.000Z",
  },
  {
    id: "tpl-full",
    title: "אימון גוף מלא ארוך במיוחד למתחילים",
    muscleGroups: ["legs", "chest", "back", "shoulders", "core"],
    exerciseIds: ["squat", "bench-press", "bent-over-row", "shoulder-press", "plank"],
    defaultSetCount: 3,
    createdAt: "2026-06-01T08:00:00.000Z",
  },
];

const session = (id: string, date: string, title: string) => ({
  id,
  date,
  title,
  muscleGroups: ["back"],
  exercises: [
    {
      exerciseId: "lat-pulldown",
      sets: [
        { setNumber: 1, weightKg: 40, reps: 10, completed: true },
        { setNumber: 2, weightKg: 45, reps: 8, completed: true },
      ],
    },
  ],
});
const HISTORY = [
  session("w2", "2026-06-15", "אימון ערב"),
  session("w1", "2026-06-12", "אימון בוקר"),
];

const DRAFT = {
  version: 1,
  updatedAt: "2026-06-16T08:00:00.000Z",
  title: "אימון פתוח",
  entries: [
    {
      exerciseId: "lat-pulldown",
      sets: [{ setNumber: 1, weightKg: 40, reps: 10, completed: false }],
    },
  ],
};

async function seed(page: Page, extra: Record<string, unknown> = {}) {
  await seedBase(page);
  await page.addInitScript(
    (entries) => {
      // Once per test, so changes made through the UI survive a reload.
      if (sessionStorage.getItem("hub-seeded")) return;
      sessionStorage.setItem("hub-seeded", "1");
      for (const [k, v] of Object.entries(entries)) {
        localStorage.setItem(k, JSON.stringify(v));
      }
    },
    {
      "yfos:workout-templates:v1": TEMPLATES,
      "yfos:workouts": HISTORY,
      ...extra,
    },
  );
}

const read = (page: Page, key: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), key);
const tab = (page: Page, name: string) => page.getByRole("tab", { name });
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name });

test("tabs: weekly plan by default, linkable, and keyboard accessible", async ({
  page,
}) => {
  await seed(page);
  await page.goto("/workouts");
  await expect(tab(page, "השבוע שלי")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "תוכנית שבועית" })).toBeVisible();
  // Only the weekly plan: the old cards are gone and other tabs aren't mounted.
  await expect(page.getByText("מרכז האימונים")).toHaveCount(0);
  await expect(page.getByTestId("personal-path")).toHaveCount(0);
  await expect(page.getByTestId("workout-recommendation")).toHaveCount(0);
  await expect(page.locator('main a[href="/gym"]')).toHaveCount(0);
  await expect(button(page, /אימון ערב/)).toHaveCount(0);

  await tab(page, "תבניות").click();
  await expect(page).toHaveURL(/\?tab=templates$/);
  await expect(page.getByRole("heading", { name: "אימון גב" })).toBeVisible();
  await page.reload();
  await expect(tab(page, "תבניות")).toHaveAttribute("aria-selected", "true");

  // RTL: left moves forward, right moves back.
  await tab(page, "תבניות").press("ArrowLeft");
  await expect(tab(page, "היסטוריה")).toBeFocused();
  await expect(button(page, /אימון ערב/)).toBeVisible();
  await tab(page, "היסטוריה").press("Home");
  await expect(tab(page, "השבוע שלי")).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveURL(/\/workouts$/);
});

test("this week: resume or discard a draft, or start a free workout", async ({
  page,
}) => {
  await seed(page, { "yfos:active-workout-draft:v1": DRAFT });
  await page.goto("/workouts");
  await expect(page.getByRole("heading", { name: "אימון פתוח" })).toBeVisible();
  await button(page, "המשך אימון").click();
  await expect(page.locator("#workout-title")).toHaveValue("אימון פתוח");
  // The hub steps aside while a workout is open.
  await expect(page.getByRole("tablist")).toHaveCount(0);

  await page.reload();
  await button(page, "מחק טיוטה").click();
  await page.getByRole("dialog").getByRole("button", { name: "מחק טיוטה" }).click();
  await expect(button(page, "המשך אימון")).toHaveCount(0);
  expect(await read(page, "yfos:active-workout-draft:v1")).toBeNull();

  await button(page, "אימון חופשי").click();
  await expect(page.getByRole("region", { name: "אימון פעיל" })).toBeVisible();
});

test("this week: today's planned workout starts, saves and counts", async ({
  page,
}) => {
  const today = { type: "workout", templateId: "tpl-back", title: "אימון גב" };
  await seed(page, {
    "yfos:weekly-plan:v1": {
      version: 1,
      days: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, today])),
    },
  });
  await page.goto("/workouts");
  await button(page, "התחל אימון").click();
  await expect(page.locator("#workout-title")).toHaveValue("אימון גב");
  await markFirstSet(page);
  await finishWorkout(page);
  await expect(page.getByTestId("workout-completion")).toBeVisible();
  await expect(page.getByText("1 מתוך 7 אימונים הושלמו השבוע")).toBeVisible();
  await button(page, "סגור הודעה").click();
  await expect(page.getByText("האימון של היום הושלם")).toBeVisible();
});

test("templates: start, create, edit and delete", async ({ page }) => {
  await seed(page);
  await page.goto("/workouts?tab=templates");

  await button(page, "עריכת תבנית: אימון גב").click();
  await page.getByRole("textbox").first().fill("גב וידיים");
  await button(page, /שמ(ור|ירת)/).last().click();
  await expect(tab(page, "תבניות")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "גב וידיים" })).toBeVisible();

  await button(page, "מחיקת תבנית: גב וידיים").click();
  await button(page, "ביטול").click();
  await expect(page.getByRole("heading", { name: "גב וידיים" })).toBeVisible();
  await button(page, "מחיקת תבנית: גב וידיים").click();
  await page.getByRole("button", { name: "מחיקה", exact: true }).click();
  expect((await read(page, "yfos:workout-templates:v1")).length).toBe(1);

  await button(page, "תבנית חדשה").click();
  await expect(page.getByRole("textbox").first()).toBeVisible();
  await page.reload();

  await button(page, /^התחל אימון: אימון גוף מלא/).click();
  await expect(page.locator("#workout-title")).toHaveValue(TEMPLATES[1].title);
});

test("history: details, save as template, duplicate and delete", async ({ page }) => {
  await seed(page);
  await page.goto("/workouts?tab=history");
  const row = button(page, /אימון ערב/);
  await expect(row).toContainText('1 תרגילים · 2 סטים · נפח 760 ק"ג');
  await expect(button(page, "מחיקת אימון")).toHaveCount(0);
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText('2 × עד 45 ק"ג')).toBeVisible();

  await button(page, "שמירת האימון כתבנית").click();
  expect((await read(page, "yfos:workout-templates:v1")).length).toBe(3);
  await button(page, "מחיקת אימון").click();
  await page.getByRole("dialog").getByRole("button", { name: "מחק אימון" }).click();
  await expect(row).toHaveCount(0);
  expect(await read(page, "yfos:workouts")).toEqual([HISTORY[1]]);

  await button(page, "שכפל אימון אחרון").click();
  await expect(page.locator("#workout-title")).toHaveValue("אימון בוקר");
});

test("every tab fits 360px in both themes", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await seed(page, {
    "yfos:weekly-plan:v1": {
      version: 1,
      days: { 0: { type: "rest" }, 3: { type: "workout", templateId: "tpl-full", title: "x" } },
    },
    "yfos:active-workout-draft:v1": DRAFT,
  });
  for (const theme of ["light", "dark"]) {
    await page.addInitScript((t) => {
      localStorage.setItem("yfos:settings", JSON.stringify({ theme: t }));
    }, theme);
    for (const id of ["week", "templates", "history"]) {
      await page.goto(`/workouts?tab=${id}`);
      await expect(page.getByRole("tabpanel")).toBeVisible();
      if (id === "history") await button(page, /אימון ערב/).click();
      await page.screenshot({
        path: `qa/screens/hub-${id}-${theme}.png`,
        animations: "disabled",
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(1);
    }
  }
});
