import { test, expect, type Page } from "@playwright/test";
import idsV2 from "./food-ids-v2.json";
import usdaMap from "../scripts/food-usda-map.json";
import { FOOD_LIBRARY, foodById, foodCategoriesInLibrary } from "../lib/food-library";
import { FOOD_NUTRITION } from "../lib/food-nutrition";
import { foodReference } from "../lib/food-reference";
import { basisFromText } from "../lib/food-portions";
import {
  findFood,
  searchFoods,
  unitsOfFood,
  valuesForEditing,
  valuesOfFood,
  type Food,
} from "../lib/foods";
import { matchLibraryItem } from "../lib/nutrition-photo";
import type { FoodLog } from "../lib/fitness-types";
import { seedWelcomeSeen } from "./fixtures";

// Reference values of the built-in foods (docs/FOOD_DATABASE.md).
const LOGS = "yfos:foodLogs";
const SAVED = "yfos:saved-food-values:v1";

test("the dataset is complete, plausible and matches its map", () => {
  const ids = FOOD_LIBRARY.map((f) => f.id);
  expect(new Set(ids).size).toBe(ids.length);
  // Foods are hidden, never removed or renamed: diaries and favorites hold their ids.
  expect(idsV2.length).toBe(250);
  expect(idsV2.filter((id) => !foodById(id))).toEqual([]);
  const visible = FOOD_LIBRARY.filter((f) => !f.hidden);
  expect([ids.length, visible.length]).toEqual([434, 403]);
  expect(new Set(visible.map((f) => f.nameHe)).size).toBe(visible.length);
  expect(Object.keys(FOOD_NUTRITION).sort()).toEqual(Object.keys(usdaMap).sort());
  expect(Object.keys(FOOD_NUTRITION).filter((id) => !ids.includes(id))).toEqual([]);
  expect(visible.filter((f) => !FOOD_NUTRITION[f.id]).map((f) => f.id).sort()).toEqual([
    "halloumi-cheese",
    "laffa-bread",
    "pesto-sauce",
    "ptitim",
    "white-cheese",
  ]);

  for (const [id, [fdcId, state, form]] of Object.entries(usdaMap)) {
    const ref = foodReference(id)!;
    expect([ref.fdcId, ref.state], id).toEqual([fdcId, state]);
    if (form) expect(ref.form).toBe(form);
    const { calories, protein, carbs, fat } = ref.values;
    expect(protein + carbs + fat, id).toBeLessThanOrEqual(101);
    for (const { unit, grams, note } of ref.portions) {
      expect(grams === undefined || (grams > 0 && grams < 700), `${id} ${unit}`).toBe(true);
      expect(note ?? "", id).not.toMatch(/[a-z]/);
    }
    // Energy follows from the macros. Alcohol, organic acids and fibre are the exceptions.
    const exceptions =
      /^(beer|light-beer|red-wine|white-wine|vodka|lemon|lime|balsamic-vinegar|cocoa-powder|sun-dried-tomatoes)$/;
    if (!exceptions.test(id)) {
      const energy = 4 * protein + 4 * carbs + 9 * fat;
      expect(Math.abs(energy - calories), id).toBeLessThanOrEqual(Math.max(16, calories * 0.15));
    }
    // The record's own name agrees with the state.
    if (/\b(raw|dry)\b/i.test(ref.description) && state === "cooked") {
      expect(ref.description, id).toMatch(/dry heat/);
    }
    if (/\bcooked\b/i.test(ref.description) && id !== "beef-salami") {
      expect(state, id).toBe("cooked");
    }
  }
  // Fixed points, so a changed map or rebuild is noticed.
  expect(foodReference("grilled-chicken-breast")?.values).toEqual({ calories: 151, protein: 30.5, carbs: 0, fat: 3.17 });
  expect(foodReference("white-rice")?.values.calories).toBe(130);
  expect(foodReference("dry-white-rice")?.values.calories).toBe(365);
  // Ambiguous or missing in the source: unknown, not guessed.
  for (const id of ["beef-steak", "tuna-plate", "white-cheese", "shakshuka", "toString"]) {
    expect(foodReference(id), id).toBeUndefined();
  }
});

const find = (query: string) => searchFoods(query, "all", [], () => false).map((f) => f.name);
const food = (id: string): Food => findFood(id, [])!;
const known = (id: string, saved = {}) => valuesOfFood(food(id), saved, [], []);

test("hidden foods stay out of the catalog, not out of favorites and history", () => {
  expect(find("שקשוקה")).toEqual([]);
  expect(find("כריך")).toEqual([]);
  expect(food("shakshuka").name).toBe("שקשוקה");
  expect(searchFoods("", "favorites", [], (id) => id === "shakshuka")).toHaveLength(1);
  // Browsing covers every offered food, and only those.
  const browsed = foodCategoriesInLibrary().flatMap((c) => searchFoods("", c, [], () => false));
  expect(browsed).toHaveLength(403);
});

test("search knows other names and spellings, best match first", () => {
  for (const [query, first] of [
    ["ביצה קשה", "ביצה קשה"],
    ["ביצים קשות", "ביצה קשה"],
    ["תפו\"א", "תפוח אדמה אפוי"],
    ["זוקיני", "קישוא, לא מבושל"],
    ["עגבניה", "עגבנייה"],
    ["מלפפונים", "מלפפון"],
    ["קוואקר", "דייסת שיבולת שועל מבושלת"],
    ["ביצים", "ביצה, לא מבושלת"],
    ["אורז", "אורז לבן, מבושל"],
    ["חלב", "חלב מלא"],
    ["נוטלה", "ממרח שוקולד ואגוזי לוז"],
    ["ספגטי", "פסטה, מבושלת"],
    ["cucumber", "מלפפון"],
    ["אבקת חלבון", "אבקת חלבון מי גבינה"],
  ]) {
    expect(find(query)[0], query).toBe(first);
  }
  expect(find("בננה")).toEqual(["בננה"]);
  expect(find("אורז")).toEqual(expect.arrayContaining(["אורז לבן, מבושל", "אורז מלא, מבושל"]));
  expect(find("קשקוש")).toEqual([]);
  // A photo of a plate means the cooked food.
  expect(matchLibraryItem("אורז לבן")?.id).toBe("white-rice");
  expect(matchLibraryItem("פסטה")?.id).toBe("pasta");
});

test("each food has the units that suit it, sized by its source", () => {
  const units = (id: string) => unitsOfFood(food(id), known(id), "gram");
  expect(units("banana")).toEqual(["gram", "unit", "cup", "serving"]);
  expect(units("milk-whole")).toEqual(["gram", "ml", "cup", "tablespoon"]);
  expect(units("olive-oil")).toEqual(["gram", "ml", "tablespoon", "teaspoon"]);
  expect(units("white-bread")).toEqual(["gram", "slice", "serving"]);
  expect(units("yogurt-plain")).toEqual(["gram", "cup", "serving", "package"]);
  expect(units("halloumi-cheese")).toHaveLength(8);
  expect(known("banana")?.unitGrams).toEqual({ unit: 118, cup: 150 });
  // The size of a package depends on the product.
  expect(known("yogurt-plain")?.unitGrams.package).toBeUndefined();

  const own = { sourceFoodId: "banana", foodName: "בננה", protein: 1.3, carbs: 27, fat: 0.4, calories: 105, updatedAt: "" };
  // The user's size wins. Values the user gave for "a banana" are for theirs, of unknown size.
  expect(known("banana", { banana: { ...own, quantity: "100 גרם", unitGrams: { unit: 90 } } })?.unitGrams).toEqual({ unit: 90, cup: 150 });
  expect(known("banana", { banana: { ...own, quantity: "יחידה" } })?.unitGrams).toEqual({ cup: 150 });
});

test("an entry keeps the portion size it was logged with", () => {
  const log: FoodLog = { id: "a", date: "2026-12-01", mealType: "snack", foodName: "בננה", quantityText: "2 יחידות", calories: 178, protein: 2, carbs: 46, fat: 1, sourceFoodId: "banana" };
  expect(valuesForEditing({ ...log, unitSize: 100 }, known("banana"))?.unitGrams.unit).toBe(100);
  // Logged before sizes were kept: not assumed to be today's.
  expect(valuesForEditing(log, known("banana"))?.unitGrams.unit).toBeUndefined();
  // Millilitres are read only where the food can be measured in them.
  expect(basisFromText("200 מ״ל")).toMatchObject({ amount: 1, unit: "serving" });
  const milk = { ...log, sourceFoodId: "milk-whole", quantityText: "200 מ״ל" };
  expect(valuesForEditing(milk, known("milk-whole"))).toMatchObject({
    basis: { amount: 200, unit: "ml" },
    measure: "gram",
    unitGrams: { ml: 1.031 },
  });
});

async function open(page: Page, path: string, data: Record<string, unknown> = {}) {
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

test("reference values, then a product label, then back", async ({ page }) => {
  const external: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith("http://localhost") && r.url().startsWith("http")) external.push(r.url());
  });
  await open(page, "/nutrition/add");
  await page.getByLabel("חיפוש במאגר האוכל").fill("אורז לבן");
  const results = page.getByTestId("food-results").getByRole("listitem");
  await expect(results).toHaveCount(2);
  await expect(results.nth(0)).toContainText("130 קל׳ · 2.7 ג׳ חלבון · 100 גרםאחרי בישול");
  await expect(results.nth(1)).toContainText("365 קל׳ · 7.1 ג׳ חלבון · 100 גרםלפני בישול");
  await results.nth(0).getByRole("button").first().click();

  const preview = page.getByTestId("food-preview");
  const save = page.getByRole("button", { name: "שמירה ליומן" });
  await page.getByLabel("כמות", { exact: true }).fill("150");
  await expect(preview).toContainText("195");
  await expect(preview).toContainText("ערכי USDA · לפי 100 גרם · אחרי בישול");
  await save.click();
  await expect(page).toHaveURL(/\/nutrition$/);
  expect((await read(page, LOGS))[0]).toMatchObject({
    quantityText: "150 גרם",
    calories: 195,
    protein: 4.04,
    referenceId: 169757,
  });
  // Nothing of the user's own to remember.
  expect(await read(page, SAVED)).toBeNull();

  // Values from a label replace the reference for this food.
  await page.goto("/nutrition/add?foodId=white-rice");
  await page.getByRole("button", { name: "עריכת ערכים" }).click();
  await expect(page.getByRole("link", { name: /Rice, white, long-grain/ })).toHaveAttribute(
    "href",
    "https://fdc.nal.usda.gov/food-details/169757/nutrients",
  );
  await page.locator("#food-calories").fill("140");
  await expect(page.getByRole("link", { name: /Rice, white/ })).toHaveCount(0);
  await save.click();
  await expect(page).toHaveURL(/\/nutrition$/);
  expect((await read(page, LOGS))[1].referenceId).toBeUndefined();
  expect((await read(page, SAVED))["white-rice"]).toMatchObject({ calories: 140 });
  expect((await read(page, SAVED))["white-rice"].referenceId).toBeUndefined();

  await page.goto("/nutrition/add?foodId=white-rice");
  await expect(preview).toContainText("הערכים שלך");
  await page.getByRole("button", { name: "עריכת ערכים" }).click();
  await page.getByRole("button", { name: "חזרה לערכי USDA" }).click();
  await expect(page.locator("#food-calories")).toHaveValue("130");
  await save.click();
  await expect(page).toHaveURL(/\/nutrition$/);
  expect((await read(page, SAVED))["white-rice"].referenceId).toBe(169757);
  expect(external).toEqual([]);
});

test("portions from the source: shown, adjustable, and never saved as the user's", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 900 });
  await open(page, "/nutrition/add?foodId=banana");
  const preview = page.getByTestId("food-preview");
  const save = page.getByRole("button", { name: "שמירה ליומן" });
  const amount = page.getByLabel("כמות", { exact: true });
  await page.getByRole("button", { name: "יחידה", exact: true }).click();
  await expect(amount).toHaveValue("1");
  const weight = page.getByLabel("כמה גרם יש ביחידה?");
  await expect(weight).toHaveValue("118");
  await expect(page.getByText("בינונית · לפי USDA")).toBeVisible();
  await expect(preview).toContainText("105");
  await page.screenshot({ path: "qa/screens/food-portion.png", animations: "disabled" });
  await save.click();
  await expect(page).toHaveURL(/\/nutrition$/);
  expect((await read(page, LOGS))[0]).toMatchObject({ quantityText: "1 יחידה", unitSize: 118 });
  expect(await read(page, SAVED)).toBeNull();

  // A smaller banana, remembered.
  await page.goto("/nutrition/add?foodId=banana");
  await weight.fill("90");
  await expect(page.getByText("לפי USDA", { exact: false })).toHaveCount(0);
  await expect(preview).toContainText("80");
  await save.click();
  await expect(page).toHaveURL(/\/nutrition$/);
  expect((await read(page, SAVED)).banana).toMatchObject({ unitGrams: { unit: 90 }, referenceId: 173944 });
  await page.goto("/nutrition/add?foodId=banana");
  await expect(weight).toHaveValue("90");
  // The first entry still means a banana of 118 g.
  const [first] = await read(page, LOGS);
  await page.goto(`/nutrition/add?edit=${first.id}`);
  await page.getByRole("button", { name: "גרם", exact: true }).click();
  await amount.fill("118");
  await expect(preview).toContainText("105");

  // A liquid by volume, with its density from the source.
  await page.goto("/nutrition/add?foodId=milk-whole");
  await page.getByRole("button", { name: "מ״ל", exact: true }).click();
  await amount.fill("200");
  await expect(page.getByText("1 מ״ל שוקל 1.031 גרם · לפי USDA")).toBeVisible();
  await expect(preview).toContainText("126");
  await page.screenshot({ path: "qa/screens/food-ml.png", animations: "disabled" });
  await save.click();
  await expect(page).toHaveURL(/\/nutrition$/);
  expect((await read(page, LOGS)).at(-1)).toMatchObject({ quantityText: "200 מ״ל", calories: 125.78 });

  // Unknown sizes are asked for, not guessed.
  await page.goto("/nutrition/add?foodId=dark-chocolate");
  await page.getByRole("button", { name: "אריזה", exact: true }).click();
  await expect(page.getByLabel("כמה גרם יש באריזה?")).toHaveValue("");
  await expect(save).toBeDisabled();
});

test("earlier entries and saved values stay the user's", async ({ page }) => {
  const old = {
    id: "old",
    date: "2026-12-01",
    mealType: "lunch",
    foodName: "אורז לבן",
    quantityText: "מנה",
    calories: 260,
    protein: 5,
    carbs: 56,
    fat: 1,
    sourceFoodId: "white-rice",
    imagePath: "/food/carbs/white-rice.webp",
    category: "carbs",
  };
  const saved = {
    banana: { sourceFoodId: "banana", foodName: "בננה", quantity: "יחידה", calories: 105, protein: 1.3, carbs: 27, fat: 0.4, updatedAt: "" },
  };
  await open(page, "/nutrition/add?foodId=banana", { [LOGS]: [old], [SAVED]: saved });
  await expect(page.getByTestId("food-preview")).toContainText("105");
  await expect(page.getByTestId("food-preview")).toContainText("הערכים שלך · לפי יחידה");

  // The old portion has no weight, so a new entry starts from 100 g of the reference.
  await page.goto("/nutrition/add?foodId=white-rice");
  await expect(page.getByLabel("כמות", { exact: true })).toHaveValue("100");

  // Portion weights alone don't turn reference values into the user's.
  await page.getByRole("button", { name: "כוס", exact: true }).click();
  await expect(page.getByLabel("כמה גרם יש בכוס?")).toHaveValue("158");
  await page.getByLabel("כמה גרם יש בכוס?").fill("160");
  await expect(page.getByTestId("food-preview")).toContainText("208");
  await page.getByRole("button", { name: "שמירה ליומן" }).click();
  await expect(page).toHaveURL(/\/nutrition$/);
  expect((await read(page, SAVED))["white-rice"]).toMatchObject({
    referenceId: 169757,
    unitGrams: { cup: 160 },
  });
  expect((await read(page, SAVED)).banana).toEqual(saved.banana);
  expect((await read(page, LOGS))[0]).toEqual(old);

  // Editing an old entry uses its own values.
  await page.goto("/nutrition/add?edit=old");
  await expect(page.getByTestId("food-preview")).toContainText("260");
});
