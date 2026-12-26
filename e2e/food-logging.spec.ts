import { test, expect, type Page } from "@playwright/test";
import type { FoodLog } from "../lib/fitness-types";
import { basisFromText, formatQuantity, parseQuantity, scaleNutrition } from "../lib/food-portions";
import { recentFoods, sanitizeCustomFoods, valuesOfFood, valuesOfLog } from "../lib/foods";
import { seedWelcomeSeen } from "./fixtures";

// The food database → quantity → diary flow (docs/FOOD_LOGGING.md). Fixed clock:
// Wednesday 2026-12-23, noon.
const NOW = new Date(2026, 11, 23, 12, 0, 0);
const LOGS = "yfos:foodLogs";
const SAVED = "yfos:saved-food-values:v1";
const CUSTOM = "yfos:custom-foods:v1";

const log = (id: string, extra: Partial<FoodLog> = {}): FoodLog => ({
  id,
  date: "2026-12-23",
  mealType: "lunch",
  foodName: "עוף",
  quantityText: "200 גרם",
  calories: 330,
  protein: 62,
  carbs: 0,
  fat: 7.2,
  ...extra,
});
// As the removed recipe library saved it.
const RECIPE_LOG = log("r1", {
  foodName: "פנקייק פרו",
  quantityText: "מנה אחת (מתכון שלם)",
  calories: 400,
  protein: 40,
  notes: "ישן",
  mealType: "breakfast",
});

test("quantities scale exactly, and units convert only through a known weight", () => {
  expect(parseQuantity("200 גרם")).toEqual({ amount: 200, unit: "gram" });
  expect(parseQuantity("1.5 פרוסות")).toEqual({ amount: 1.5, unit: "slice" });
  expect(parseQuantity("מנה אחת")).toEqual({ amount: 1, unit: "serving" });
  expect(parseQuantity("כוס")).toEqual({ amount: 1, unit: "cup" });
  for (const words of ["", "גרם", "חצי צלחת", "0 גרם", "2 ביצים"]) {
    expect(parseQuantity(words)).toBeNull();
  }
  expect(basisFromText("חצי צלחת")).toEqual({ amount: 1, unit: "serving", text: "חצי צלחת" });
  expect([formatQuantity(1, "slice"), formatQuantity(2, "slice")]).toEqual(["1 פרוסה", "2 פרוסות"]);

  const values = { calories: 165, protein: 31, carbs: 0, fat: 3.6 };
  const per100 = { amount: 100, unit: "gram" } as const;
  expect(scaleNutrition(values, per100, 150, "gram")).toEqual({
    calories: 247.5,
    protein: 46.5,
    carbs: 0,
    fat: 5.4,
  });
  expect(scaleNutrition(values, per100, 2, "slice")).toBeNull();
  expect(scaleNutrition(values, per100, 2, "slice", { slice: 30 })).toMatchObject({
    calories: 99,
    protein: 18.6,
  });
  // From a portion to grams, and between two portions.
  const perCup = { amount: 1, unit: "cup" } as const;
  expect(scaleNutrition(values, perCup, 120, "gram", { cup: 240 })).toMatchObject({ protein: 15.5 });
  expect(scaleNutrition(values, perCup, 2, "slice", { cup: 240 })).toBeNull();
  expect(scaleNutrition(values, perCup, 0, "cup")).toBeNull();
  // Calories that were never entered stay unknown.
  expect(scaleNutrition({ protein: 10, carbs: 0, fat: 0 }, per100, 50, "gram")).toEqual({
    protein: 5,
    carbs: 0,
    fat: 0,
  });
});

test("recents and known values come from the user's own data", () => {
  const logs = [
    log("a", { sourceFoodId: "omelet", foodName: "חביתה" }),
    log("b", { foodName: "אורז" }),
    log("c", { sourceFoodId: "omelet", foodName: "חביתה", quantityText: "מנה", protein: 14 }),
    log("d", { date: "2026-12-20", foodName: "אורז" }),
  ];
  expect(recentFoods(logs).map((l) => l.id)).toEqual(["c", "b"]);
  const omelet = { id: "omelet", name: "חביתה", category: "breakfast", custom: false } as const;
  const shakshuka = { ...omelet, id: "shakshuka", name: "שקשוקה" };
  const cooked = [{ ...logs[2], sourceFoodId: "shakshuka" }];
  expect(valuesOfFood(shakshuka, {}, [], cooked)).toMatchObject({
    values: { protein: 14 },
    basis: { amount: 1, unit: "serving" },
  });
  expect(valuesOfFood(shakshuka, {}, [], [])).toBeNull();
  // Saved values, then the reference, then earlier entries.
  expect(valuesOfFood(omelet, {}, [], logs)).toMatchObject({
    values: { calories: 154, protein: 10.6 },
    basis: { amount: 100, unit: "gram" },
    referenceId: 172185,
  });
  const saved = { sourceFoodId: "omelet", foodName: "חביתה", quantity: "מנה", calories: 200, protein: 13, carbs: 1, fat: 15, updatedAt: "" };
  const own = valuesOfFood(omelet, { omelet: saved }, [], logs);
  expect(own).toMatchObject({ values: { calories: 200 } });
  expect(own?.referenceId).toBeUndefined();
  expect(
    sanitizeCustomFoods([{ id: "x", name: "א", quantity: "מנה", protein: -1, carbs: 0, fat: 0 }, 5]),
  ).toEqual([]);
});

async function open(page: Page, path: string, data: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(NOW);
  await seedWelcomeSeen(page);
  await page.addInitScript((entries) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, JSON.stringify(v));
  }, data);
  await page.goto(path);
}
const read = (page: Page, key: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), key);
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });

/** Every entry has one actions button. */
const diaryEntries = (page: Page) => page.getByRole("button", { name: /^פעולות — / });

test("the diary groups by meal; entries are duplicated, undone and deleted", async ({ page }) => {
  await open(page, "/nutrition", {
    "yfos:settings": { proteinGoal: 140, calorieGoal: 2200 },
    [LOGS]: [
      log("a", { imagePath: "/food/proteins/grilled-chicken-breast.webp", sourceFoodId: "grilled-chicken-breast" }),
      RECIPE_LOG,
      // A restored entry with an unknown meal must still be listed.
      log("odd", { mealType: "brunch" as FoodLog["mealType"], foodName: "מרק" }),
    ],
  });
  const meal = (name: string) => page.getByRole("region", { name });
  await expect(meal("ארוחת בוקר")).toContainText("פנקייק פרו");
  await expect(meal("ארוחת צהריים")).toContainText("עוף200 גרם · 62 ג׳ חלבון");
  await expect(meal("נשנוש")).toContainText("מרק");
  await expect(meal("ארוחת ערב")).toHaveCount(0);

  const summary = page.getByTestId("macro-summary");
  await expect(summary).toContainText("1,060 מתוך 2,200 קלוריות");
  await expect(summary).toContainText("164 מתוך 140 ג׳");
  await expect(summary.getByText("חלבון")).toHaveCount(1);
  // Trackers that live on Today, the calculator, and the unavailable photo card.
  await expect(page.getByRole("link", { name: /פתח מעקב/ })).toHaveCount(0);
  await expect(page.getByText("חשב יעד חלבון")).toHaveCount(0);

  await button(page, "פעולות — עוף").click();
  await page.getByRole("menuitem", { name: "שכפול" }).click();
  await expect(diaryEntries(page)).toHaveCount(4);
  await button(page, "ביטול").click();
  await expect(diaryEntries(page)).toHaveCount(3);
  await button(page, "פעולות — מרק").click();
  await page.getByRole("menuitem", { name: "מחיקה" }).click();
  await expect(diaryEntries(page)).toHaveCount(2);
  expect((await read(page, LOGS)).map((l: FoodLog) => l.id)).toEqual(["a", "r1"]);
});

test("a deleted entry can be put back exactly as it was, once", async ({ page }) => {
  const other = log("old", { date: "2020-01-01" });
  const logs = [other, log("a"), { ...RECIPE_LOG, extra: "kept" }, log("c", { foodName: "מרק" })];
  // Order matters only within a day.
  const byDay = (all: FoodLog[]) => [...all].sort((a, b) => a.date.localeCompare(b.date));
  await open(page, "/nutrition", { [LOGS]: logs });
  const summary = page.getByTestId("macro-summary");
  const before = await summary.innerText();
  for (const name of ["עוף", RECIPE_LOG.foodName, "מרק"]) {
    await button(page, `פעולות — ${name}`).click();
    await page.getByRole("menuitem", { name: "מחיקה" }).click();
    await expect(diaryEntries(page)).toHaveCount(2);
    await expect(page.getByRole("status").filter({ hasText: `${name} נמחק` })).toBeVisible();
    await button(page, "ביטול").click();
    await expect(diaryEntries(page)).toHaveCount(3);
    expect(byDay(await read(page, LOGS))).toEqual(byDay(logs));
  }
  expect(await summary.innerText()).toBe(before);
});

test("a real zero is shown as 0, and only missing values as missing", async ({ page }) => {
  const zero = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  const missing = log("m", { foodName: "לא ידוע", mealType: "dinner", ...zero, calories: undefined });
  const logs = [log("z", { foodName: "סודה", mealType: "lunch", ...zero }), missing];
  expect(valuesOfLog(logs[0])).toMatchObject({ values: zero });
  expect(valuesOfLog(missing)).toBeNull();
  const own = { id: "cfood-1", name: "סודה", quantity: "100 גרם", createdAt: "", ...zero };
  const food = { id: own.id, name: own.name, category: "other", custom: true } as const;
  expect(valuesOfFood(food, {}, [own], [])).toMatchObject({ values: zero });
  expect(valuesOfFood(food, {}, [{ ...own, calories: undefined }], [])).toBeNull();

  await open(page, "/nutrition", { [LOGS]: logs });
  await expect(page.getByRole("link", { name: "עריכה — סודה" })).toHaveText(/0 ג׳ חלבון0קל׳$/);
  await expect(page.getByRole("link", { name: "עריכה — לא ידוע" })).toHaveText(/חסרים ערכים—קל׳$/);
  await expect(page.getByRole("region", { name: "ארוחת צהריים" })).toContainText("0 קל׳");
  await expect(page.getByRole("region", { name: "ארוחת ערב" })).not.toContainText("0 קל׳");
  // Saving it again keeps the zero.
  await page.getByRole("link", { name: "עריכה — סודה" }).click();
  await page.locator('form button[type="submit"]').click();
  await expect(page.getByRole("link", { name: "עריכה — סודה" })).toBeVisible();
  expect((await read(page, LOGS))[0]).toMatchObject(zero);
});

test("search stays in reach, filters combine, and quick adding can be undone", async ({ page }) => {
  const recents = [
    log("a", { date: "2026-12-21", foodName: "מרק" }),
    log("b", { date: "2026-12-20", foodName: "סלט", mealType: "dinner" }),
  ];
  await open(page, "/nutrition/add", { [LOGS]: recents });
  const rows = page.getByTestId("recent-foods").getByRole("listitem");
  await button(page, "הוספה מהירה — סלט").click();
  // Today, the meal is the one of the hour: noon.
  await expect(page.getByRole("status")).toContainText("סלט נוסף לארוחת צהריים");
  // The order doesn't change under the finger.
  await expect(rows.first()).toContainText("מרק");
  expect(await read(page, LOGS)).toHaveLength(3);
  await button(page, "ביטול").click();
  expect(await read(page, LOGS)).toEqual(recents);

  await page.evaluate(() => window.scrollTo({ top: 3000, behavior: "instant" }));
  const search = page.getByLabel("חיפוש במאגר האוכל");
  await expect(search).toBeInViewport({ ratio: 1 });
  const header = (await page.locator("header").first().boundingBox())!;
  expect((await search.boundingBox())!.y).toBeGreaterThanOrEqual(header.y + header.height);

  await button(page, "ירקות").click();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(button(page, "מאגר")).toHaveAttribute("aria-pressed", "true");
  await button(page, "הכל").click();

  // A straight apostrophe finds the Hebrew geresh.
  await search.fill("קוטג'");
  const results = page.getByTestId("food-results").getByRole("listitem");
  await expect(results).toHaveCount(3);
  for (const [name, values] of [
    ["4%", "98 קל׳ · 11.1 ג׳ חלבון · 100 גרם"],
    ["2%", "81 קל׳ · 10.4 ג׳ חלבון · 100 גרם"],
    ["1%", "72 קל׳ · 12.4 ג׳ חלבון · 100 גרם"],
  ]) {
    await expect(results.filter({ hasText: `קוטג׳ ${name}` })).toContainText(values);
  }
  await search.fill("שיבולת שועל");
  await expect(results.filter({ hasText: "יבשה" })).toContainText("379 קל׳ · 13.2 ג׳ חלבון · 100 גרםלפני בישול");
  await expect(results.filter({ hasText: "מבושלת" })).toContainText("71 קל׳ · 2.5 ג׳ חלבון · 100 גרםבמים, בלי תוספות");
});

test("the protein calculator is in Settings", async ({ page }) => {
  await open(page, "/more");
  await page.getByRole("link", { name: /מחשבון חלבון/ }).click();
  await expect(page).toHaveURL(/\/settings#protein-calculator$/);
  await button(page, /חשב יעד חלבון/).click();
  await page.getByLabel("משקל גוף (ק״ג)").fill("80");
  await button(page, /^שמור \d+ גרם כיעד יומי$/).click();
  const { proteinGoal } = await read(page, "yfos:settings");
  await expect(page.locator("#protein-goal")).toHaveValue(String(proteinGoal));
});

test("search, enter values once, preview, save; next time only the quantity", async ({ page }) => {
  await open(page, "/");
  await page.getByRole("link", { name: "הוסף אוכל" }).click();
  await page.getByLabel("חיפוש במאגר האוכל").fill("חלומי");
  await button(page, /^גבינת חלומי/).first().click();
  const preview = page.getByTestId("food-preview");
  await expect(preview).toContainText("—");
  await page.locator("#food-calories").fill("150");
  await page.locator("#food-protein").fill("10,5");
  await page.locator("#food-fat").fill("12");
  await page.getByLabel("כמות", { exact: true }).fill("200");
  await expect(preview).toContainText("300");
  await expect(preview).toContainText("21 ג׳");
  await button(page, "שמירה ליומן").click();

  await expect(page).toHaveURL(/\/nutrition$/);
  await expect(diaryEntries(page)).toHaveCount(1);
  await expect(page.getByTestId("macro-summary")).toContainText("300 מתוך");
  const [saved] = await read(page, LOGS);
  expect(saved).toMatchObject({
    date: "2026-12-23",
    foodName: "גבינת חלומי",
    sourceFoodId: "halloumi-cheese",
    quantityText: "200 גרם",
    calories: 300,
    protein: 21,
    carbs: 0,
    fat: 24,
  });
  expect((await read(page, SAVED))["halloumi-cheese"]).toMatchObject({ quantity: "100 גרם", protein: 10.5 });

  // Again, in slices: a weight is needed, then remembered.
  await page.goto("/nutrition/add?foodId=halloumi-cheese");
  await expect(page.getByLabel("כמות", { exact: true })).toHaveValue("200");
  await button(page, "פרוסה").click();
  await expect(button(page, "שמירה ליומן")).toBeDisabled();
  await page.getByLabel("כמה גרם יש בפרוסה?").fill("40");
  await expect(preview).toContainText("60");
  await button(page, "שמירה ליומן").click();
  await expect(page.getByTestId("macro-summary")).toContainText("360 מתוך");
  expect((await read(page, SAVED))["halloumi-cheese"].unitGrams).toEqual({ slice: 40 });
});

test("the selected day is kept, and entries are edited in place", async ({ page }) => {
  await open(page, "/nutrition", {
    [LOGS]: [RECIPE_LOG, log("y1", { date: "2026-12-22" })],
  });
  // Entries from the removed recipe library stay as they were.
  await expect(page.getByText("פנקייק פרו")).toBeVisible();
  await button(page, "היום הקודם").click();
  await expect(page.getByText("אתמול")).toBeVisible();
  await expect(diaryEntries(page)).toHaveCount(1);

  await page.getByRole("link", { name: "הוסף אוכל" }).click();
  await expect(page.getByTestId("diary-date")).toContainText("22 בדצמבר");
  await button(page, "הוספה מהירה — פנקייק פרו").click();
  // It is noon, but on a past day the entry keeps its own meal. The list stays open.
  await expect(page.getByRole("status")).toContainText("פנקייק פרו נוסף לארוחת בוקר");
  expect((await read(page, LOGS)).at(-1)).toMatchObject({ date: "2026-12-22", mealType: "breakfast" });
  await button(page, "חזרה").click();
  await expect(page).toHaveURL(/\/nutrition\?date=2026-12-22$/);
  await expect(diaryEntries(page)).toHaveCount(2);

  await page.getByRole("link", { name: "עריכה — עוף" }).click();
  await page.getByLabel("כמות", { exact: true }).fill("100");
  await button(page, "ארוחת ערב").click();
  await button(page, "שמירת שינויים").click();
  await expect(page.getByTestId("macro-summary")).toContainText("565 מתוך");
  let logs: FoodLog[] = await read(page, LOGS);
  expect(logs).toHaveLength(3);
  expect(logs.find((l) => l.id === "y1")).toEqual(
    log("y1", { date: "2026-12-22", mealType: "dinner", quantityText: "100 גרם", calories: 165, protein: 31, fat: 3.6 }),
  );

  // Changing only the meal keeps everything else, including unreadable quantities.
  await page.goto("/nutrition");
  await page.getByRole("link", { name: "עריכה — פנקייק פרו" }).click();
  await button(page, "נשנוש").click();
  await button(page, "שמירת שינויים").click();
  await expect(page).toHaveURL(/\/nutrition$/);
  logs = await read(page, LOGS);
  expect(logs.find((l) => l.id === "r1")).toEqual({ ...RECIPE_LOG, mealType: "snack" });
});

test("personal foods, favorites, Back, and backup", async ({ page }) => {
  await open(page, "/nutrition/add");
  await page.getByLabel("חיפוש במאגר האוכל").fill("לחם של סבתא");
  await expect(page.getByText("לא נמצאו מאכלים מתאימים.")).toBeVisible();
  await button(page, "מאכל חדש: לחם של סבתא").click();
  await expect(page.getByLabel("שם המאכל")).toHaveValue("לחם של סבתא");
  await button(page, "פרוסה").click();
  await page.locator("#food-calories").fill("90");
  await page.locator("#food-carbs").fill("17");
  await button(page, "שמירה והמשך לכמות").click();
  await button(page, "מועדף").click();
  await button(page, "2").click();
  await expect(page.getByTestId("food-preview")).toContainText("180");

  // Back keeps the search, and the food is now in the database.
  await button(page, "חזרה").click();
  await expect(page.getByLabel("חיפוש במאגר האוכל")).toHaveValue("לחם של סבתא");
  await expect(page.getByTestId("food-results")).toContainText("90 קל׳ · 0 ג׳ חלבון · 1 פרוסה");
  await page.getByLabel("חיפוש במאגר האוכל").fill("");
  await button(page, "מועדפים").click();
  await expect(page.getByTestId("food-results").getByRole("listitem")).toHaveCount(1);

  const custom = await read(page, CUSTOM);
  await page.goto("/backup");
  const download = page.waitForEvent("download");
  await button(page, /ייצא גיבוי/).click();
  const chunks: Buffer[] = [];
  for await (const chunk of await (await download).createReadStream()) chunks.push(chunk as Buffer);
  const backup = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  expect(backup.backupVersion).toBe(1);
  expect(backup.data.customFoods).toEqual(custom);

  // Deleting a food leaves the diary alone.
  await page.goto(`/nutrition/add?foodId=${custom[0].id}`);
  await button(page, "שמירה ליומן").click();
  await expect(page).toHaveURL(/\/nutrition$/);
  await page.goto(`/nutrition/add?editFood=${custom[0].id}`);
  await button(page, "מחיקת המאכל").click();
  await page.getByRole("dialog").getByRole("button", { name: "מחיקה" }).click();
  await expect(page.getByLabel("חיפוש במאגר האוכל")).toBeVisible();
  expect(await read(page, CUSTOM)).toEqual([]);
  expect(await read(page, LOGS)).toHaveLength(1);
});

test("recipes and the old library address lead to the diary and the database", async ({ page }) => {
  await open(page, "/recipes/pancake-pro");
  await expect(page).toHaveURL(/\/nutrition$/);
  await page.goto("/nutrition/library?view=favorites");
  await expect(page).toHaveURL(/\/nutrition\/add\?view=favorites$/);
  await expect(button(page, "מועדפים")).toHaveAttribute("aria-pressed", "true");
  await page.goto("/more");
  await expect(page.locator('a[href^="/recipes"]')).toHaveCount(0);
  await expect(page.locator('a[href="/nutrition/add"]')).toHaveCount(1);
  // Photos of old recipe entries are still served.
  expect((await page.request.get("/recipes/protein-sweets/pancake-pro.webp")).status()).toBe(200);
});

test("fits 360px in both themes", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 900 });
  const saved = {
    omelet: { sourceFoodId: "omelet", foodName: "חביתה", quantity: "100 גרם", calories: 154, protein: 11, carbs: 1, fat: 12, updatedAt: "" },
  };
  for (const theme of ["light", "dark"]) {
    await open(page, "/nutrition", {
      "yfos:settings": { theme, proteinGoal: 140, calorieGoal: 2200 },
      [LOGS]: [log("a", { foodName: "חזה עוף בגריל עם תוספת ארוכה", sourceFoodId: "omelet", imagePath: "/food/breakfast/omelet.webp" }), RECIPE_LOG],
      [SAVED]: saved,
    });
    await page.evaluate((t) => localStorage.setItem("yfos:settings", JSON.stringify({ theme: t, proteinGoal: 140, calorieGoal: 2200 })), theme);
    for (const [name, path] of [
      ["diary", "/nutrition"],
      ["picker", "/nutrition/add"],
      ["quantity", "/nutrition/add?foodId=omelet"],
      ["values", "/nutrition/add?foodId=shakshuka"],
      ["reference", "/nutrition/add?foodId=oats"],
      ["custom", "/nutrition/add?create="],
    ]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: `qa/screens/food-${name}-${theme}.png`, animations: "disabled" });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
        name,
      ).toBeLessThanOrEqual(1);
    }
  }
});
