import { test, expect, type Page } from "@playwright/test";
import { seedWelcomeSeen } from "./fixtures";

// Dormant value-extractor QA (Nutrition IA Reset). This project runs against the
// :3940 dev server, started WITHOUT any AI env (see playwright.config.ts), so
// `isNutritionAiConfigured()` is false and `/nutrition` renders the inert
// `PhotoScanCardDisabled` (the "חלץ ערכים מתמונה או טקסט · בקרוב" placeholder)
// instead of the active capture flow.
//
// Hard guarantees verified here: the placeholder is still visible, it never
// mounts a file input or opens upload, it never calls POST
// /api/nutrition/analyze-photo, it logs no console errors, and the food database
// stays usable.

async function gotoNutrition(page: Page) {
  await seedWelcomeSeen(page);
  await page.goto("/nutrition");
}

test("extractor placeholder appears in a 'בקרוב' state when AI is disabled", async ({
  page,
}) => {
  await gotoNutrition(page);
  await expect(
    page.getByText("חלץ ערכים מתמונה או טקסט", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(/בעתיד תוכל להעלות תמונה של תווית או להדביק טקסט/),
  ).toBeVisible();
  // "בקרוב" appears twice on the placeholder (the badge + the disabled button).
  await expect(page.getByText("בקרוב", { exact: true }).first()).toBeVisible();
});

test("dormant extractor shows a non-interactive 'בקרוב' button", async ({
  page,
}) => {
  await gotoNutrition(page);
  const cta = page.getByRole("button", { name: /בקרוב/ });
  await expect(cta).toBeVisible();
  await expect(cta).toBeDisabled();
});

test("dormant extractor never mounts a file input or opens upload", async ({ page }) => {
  await gotoNutrition(page);
  // The active flow mounts two hidden <input type=file>; the placeholder must not.
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  // Tapping the inert card never reveals the pre-capture sheet.
  await page.getByText("חלץ ערכים מתמונה או טקסט", { exact: true }).click();
  await expect(
    page.getByText(/התמונה משמשת ליצירת טיוטת תזונה בלבד/),
  ).toHaveCount(0);
});

test("dormant extractor makes no call to the analyze route and logs no errors", async ({
  page,
}) => {
  const analyzeCalls: string[] = [];
  page.on("request", (req) => {
    if (
      req.method() === "POST" &&
      req.url().includes("/api/nutrition/analyze-photo")
    ) {
      analyzeCalls.push(req.url());
    }
  });
  const consoleErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });

  await gotoNutrition(page);
  await page.getByText("חלץ ערכים מתמונה או טקסט", { exact: true }).click();
  await expect(page.getByText("בקרוב", { exact: true }).first()).toBeVisible();

  expect(analyzeCalls).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("the food database is the one way to add food", async ({ page }) => {
  await gotoNutrition(page);
  await expect(page.getByText("בינתיים אפשר להוסיף ממאגר האוכל")).toBeVisible();
  await expect(page.getByText(/מתכון|מתכונים/)).toHaveCount(0);
  await page.getByRole("link", { name: "הוסף אוכל" }).click();
  await expect(page).toHaveURL(/\/nutrition\/add$/);
  await expect(page.getByLabel("חיפוש במאגר האוכל")).toBeVisible();
});

test("daily summary leads and secondary trackers sit lower", async ({ page }) => {
  await gotoNutrition(page);
  // "תזונה היום" daily nutrition summary renders near the top.
  await expect(page.getByText("תזונה היום", { exact: true })).toBeVisible();
  await expect(page.getByText("קלוריות היום")).toBeVisible();
  // Water + supplements stay available but framed as secondary tracking.
  await expect(page.getByText("מעקבים נוספים", { exact: true })).toBeVisible();
});

test("the empty food journal is calm", async ({ page }) => {
  await gotoNutrition(page);
  await expect(page.getByText("יומן האוכל של היום", { exact: true })).toBeVisible();
  await expect(page.getByText("עדיין לא נרשם אוכל היום")).toBeVisible();
  await expect(page.getByRole("button", { name: /^הוסף שוב/ })).toHaveCount(0);
});
