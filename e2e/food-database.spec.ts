import { test, expect, type Page } from "@playwright/test";
import usdaMap from "../scripts/food-usda-map.json";
import { FOOD_LIBRARY } from "../lib/food-library";
import { FOOD_NUTRITION } from "../lib/food-nutrition";
import { foodReference } from "../lib/food-reference";
import { seedWelcomeSeen } from "./fixtures";

// Reference values of the built-in foods (docs/FOOD_DATABASE.md).
const LOGS = "yfos:foodLogs";
const SAVED = "yfos:saved-food-values:v1";

test("the dataset is complete, plausible and matches its map", () => {
  const ids = FOOD_LIBRARY.map((f) => f.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids.length).toBe(250);
  expect(Object.keys(FOOD_NUTRITION).sort()).toEqual(Object.keys(usdaMap).sort());
  expect(Object.keys(FOOD_NUTRITION).filter((id) => !ids.includes(id))).toEqual([]);
  expect(ids.length - Object.keys(FOOD_NUTRITION).length).toBe(34);

  for (const [id, [fdcId, state, form]] of Object.entries(usdaMap)) {
    const ref = foodReference(id)!;
    expect([ref.fdcId, ref.state], id).toEqual([fdcId, state]);
    if (form) expect(ref.form).toBe(form);
    const { calories, protein, carbs, fat } = ref.values;
    expect(protein + carbs + fat, id).toBeLessThanOrEqual(101);
    // Energy follows from the macros. Alcohol and organic acids are the exceptions.
    if (!["beer", "red-wine", "lemon"].includes(id)) {
      const energy = 4 * protein + 4 * carbs + 9 * fat;
      expect(Math.abs(energy - calories), id).toBeLessThanOrEqual(Math.max(16, calories * 0.15));
    }
    // The record's own name agrees with the state.
    if (/\b(raw|dry)\b/i.test(ref.description) && state === "cooked") {
      expect(ref.description, id).toMatch(/dry heat/);
    }
    if (/\bcooked\b/i.test(ref.description)) expect(state, id).toBe("cooked");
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
