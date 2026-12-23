import { test, expect } from "@playwright/test";
import { seedWelcomeSeen } from "./fixtures";

// Runs against the :3940 server, where AI is off (see playwright.config.ts), as in
// production: /nutrition shows no trace of the photo feature.
test("without AI the photo card isn't shown and nothing calls its route", async ({ page }) => {
  const analyzeCalls: string[] = [];
  page.on("request", (req) => {
    if (req.url().includes("/api/nutrition/analyze-photo")) analyzeCalls.push(req.url());
  });
  const consoleErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  await seedWelcomeSeen(page);
  await page.goto("/nutrition");
  await expect(page.getByText("עדיין לא נרשם אוכל היום")).toBeVisible();
  await expect(page.getByText(/חלץ ערכים|בקרוב/)).toHaveCount(0);
  await expect(page.locator('input[type="file"]')).toHaveCount(0);

  await page.getByRole("link", { name: "הוסף אוכל" }).click();
  await expect(page).toHaveURL(/\/nutrition\/add$/);
  await expect(page.getByLabel("חיפוש במאגר האוכל")).toBeVisible();
  expect(analyzeCalls).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
