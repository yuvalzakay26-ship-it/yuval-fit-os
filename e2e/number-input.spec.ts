import { expect, test, type Page } from "@playwright/test";
import { seedWelcomeSeen } from "./fixtures";

// Number fields keep what is typed, with a dot or a comma, and store exactly that.

const TEMPLATE = {
  id: "t1",
  title: "חזה",
  muscleGroups: ["chest"],
  exerciseIds: ["bench-press"],
  defaultSetCount: 2,
  createdAt: "2026-01-01T00:00:00.000Z",
};
const TEMPLATES = "yfos:workout-templates:v1";
const read = (page: Page, key: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), key);
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function open(page: Page, path: string, data: Record<string, unknown> = {}) {
  await seedWelcomeSeen(page);
  await page.goto("/privacy");
  await page.evaluate((all) => {
    for (const [k, v] of Object.entries(all)) localStorage.setItem(k, JSON.stringify(v));
  }, data);
  await page.goto(path);
}
/** Erase with the keyboard, then type. */
async function retype(page: Page, selector: string, text: string) {
  const field = page.locator(selector);
  await field.click();
  await page.keyboard.press("End");
  for (let n = (await field.inputValue()).length; n > 0; n--) await page.keyboard.press("Backspace");
  await expect(field).toHaveValue("");
  await page.keyboard.type(text);
  await expect(field).toHaveValue(text);
}

test("goals can be erased and retyped; one left empty keeps its value", async ({ page }) => {
  await open(page, "/settings", {
    "yfos:settings": { proteinGoal: 180, calorieGoal: 2600, waterGoalMl: 3000, bodyWeightKg: 80 },
  });
  const goals = async () => {
    const s = await read(page, "yfos:settings");
    return [s.proteinGoal, s.calorieGoal, s.waterGoalMl, s.bodyWeightKg];
  };
  await retype(page, "#protein-goal", "165");
  await retype(page, "#calorie-goal", "2400");
  await retype(page, "#water-goal", "2,5");
  expect(await goals()).toEqual([165, 2400, 2500, 80]);
  await retype(page, "#water-goal", "0.75");
  expect(await goals()).toEqual([165, 2400, 750, 80]);

  await retype(page, "#protein-goal", "");
  await retype(page, "#calorie-goal", "");
  await retype(page, "#water-goal", "");
  await page.locator("#water-goal").blur();
  await expect(page.locator("#protein-goal")).toHaveValue("165");
  await expect(page.locator("#calorie-goal")).toHaveValue("2400");
  await expect(page.locator("#water-goal")).toHaveValue("0.75");
  expect(await goals()).toEqual([165, 2400, 750, 80]);

  await page.getByRole("button", { name: /חשב יעד חלבון/ }).click();
  await retype(page, "#body-weight", "82,4");
  expect(await goals()).toEqual([165, 2400, 750, 82.4]);
  await page.reload();
  await expect(page.locator("#calorie-goal")).toHaveValue("2400");
});

test("a set's weight takes a comma or a dot, and nothing that isn't a number", async ({ page }) => {
  await open(page, "/workouts?start=t1", { [TEMPLATES]: [TEMPLATE] });
  const weight = page.getByLabel('משקל (ק"ג), סט 1');
  const stored = async () =>
    (await read(page, "yfos:active-workout-draft:v1"))?.entries[0].sets[0].weightKg;
  for (const [typed, shown, value] of [
    ["62,5", "62,5", 62.5],
    ["42.50", "42.50", 42.5],
    ["0,75", "0,75", 0.75],
    ["-20", "20", 20],
    ["1,2,3", "1,23", 1.23],
    ["7a", "7", 7],
  ] as const) {
    await weight.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Backspace");
    await page.keyboard.type(typed);
    await expect(weight).toHaveValue(shown);
    await expect.poll(stored).toBe(value);
  }
  await weight.fill("62,5");
  await weight.blur();
  await expect(weight).toHaveValue("62.5");
});

test("editing a saved workout with a comma changes only that set", async ({ page }) => {
  const set = (setNumber: number) => ({ setNumber, weightKg: 60, reps: 8, completed: true });
  const workout = {
    id: "w1", date: "2026-01-04", title: "חזה", muscleGroups: ["chest"], durationMs: 60000,
    exercises: [{ exerciseId: "bench-press", sets: [set(1), set(2)] }],
  };
  await open(page, "/workouts?tab=history&workout=w1", { "yfos:workouts": [workout] });
  await page.getByRole("button", { name: /ערי/ }).first().click();
  await page.getByLabel('משקל (ק"ג), סט 1').fill("62,5");
  await button(page, "שמירת שינויים").click();
  await expect
    .poll(async () => (await read(page, "yfos:workouts"))[0])
    .toEqual({
      ...workout,
      exercises: [{ exerciseId: "bench-press", sets: [{ ...set(1), weightKg: 62.5 }, set(2)] }],
    });
});

test("water amounts and presets take a comma", async ({ page }) => {
  await open(page, "/nutrition/water");
  await page.getByLabel('כמות מותאמת במ"ל').fill("330,4");
  await button(page, "הוסף כמות מותאמת").click();
  expect((await read(page, "yfos:water-logs:v1"))[0].totalMl).toBe(330);
  await page.goto("/nutrition/water/presets");
  const amount = page.locator('[id^="amount-"]').first();
  await amount.fill("250,4");
  await expect(amount).toHaveValue("250,4");
});

test("leaving a template with unsaved changes asks first", async ({ page }) => {
  await open(page, "/workouts?tab=templates", { [TEMPLATES]: [TEMPLATE] });
  const dialog = page.getByRole("dialog", { name: "לצאת בלי לשמור?" });
  const title = page.locator("#template-title");
  const create = () => button(page, "תבנית חדשה").click();
  const home = page.locator('nav a[href="/"]').first();

  // Nothing changed: no question.
  await create();
  await button(page, "ביטול").click();
  await expect(title).toHaveCount(0);

  // A link: stay keeps the edit.
  await create();
  await title.fill("גב");
  await page.locator("#template-exercise-picker").selectOption({ index: 3 });
  await home.click();
  await dialog.getByRole("button", { name: "המשך לערוך" }).click();
  await expect(title).toHaveValue("גב");
  // Browser Back, and the cancel button.
  await page.goBack();
  await dialog.getByRole("button", { name: "המשך לערוך" }).click();
  await expect(title).toHaveValue("גב");
  await button(page, "ביטול").click();
  await dialog.getByRole("button", { name: "המשך לערוך" }).click();
  await expect(title).toHaveValue("גב");

  // Saving doesn't ask, and adds one template even when tapped twice.
  await button(page, "שמירת תבנית").dblclick();
  await expect(title).toHaveCount(0);
  await expect(dialog).toHaveCount(0);
  let stored = await read(page, TEMPLATES);
  expect(stored).toHaveLength(2);
  expect(stored).toContainEqual(TEMPLATE);

  // Leaving discards, and stores nothing.
  await create();
  await title.fill("לא לשמור");
  await button(page, "ביטול").click();
  await dialog.getByRole("button", { name: "צא בלי לשמור" }).click();
  await expect(title).toHaveCount(0);
  await create();
  await title.fill("לא לשמור");
  await home.click();
  await dialog.getByRole("button", { name: "צא בלי לשמור" }).click();
  await expect(page).toHaveURL(/\/$/);
  stored = await read(page, TEMPLATES);
  expect(stored).toHaveLength(2);
});
