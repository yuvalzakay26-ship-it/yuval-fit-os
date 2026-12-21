import { test, expect, type Page } from "@playwright/test";
import { seedEntered } from "./fixtures";

// QA for the optional profile prompt (docs/PERSONAL_PROFILE_V1.md). The prompt is
// never a gate: it never covers the dashboard or the public info pages, and is
// dismissible per session.

const PROMPT_TITLE = "נכיר אותך כדי להתאים את החוויה?";
// Dismissal is now SESSION-level (sessionStorage), not a permanent device flag.
const DISMISS_KEY = "yfos:profile-onboarding-dismissed-session:v1";


async function seedProfile(page: Page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem(
        "yfos:personal-profile:v1",
        JSON.stringify({ goal: "להתחזק", updatedAt: "2026-06-01T08:00:00.000Z" }),
      );
    } catch {
      /* ignore */
    }
  });
}

test("a non-dashboard screen without a profile shows the optional onboarding prompt", async ({
  page,
}) => {
  await seedEntered(page);
  await page.goto("/workouts");
  await expect(page.getByText(PROMPT_TITLE)).toBeVisible();
  await expect(page.getByRole("button", { name: "בוא נתחיל" })).toBeVisible();
  await expect(page.getByRole("button", { name: "לא עכשיו" })).toBeVisible();
  // Underlying app is still mounted (not blocked) behind it.
  await expect(page.locator("main")).toBeVisible();
});

test("'לא עכשיו' dismisses the prompt for the session (no return on reload)", async ({
  page,
}) => {
  await seedEntered(page);
  await page.goto("/workouts");
  await page.getByRole("button", { name: "לא עכשיו" }).click();
  await expect(page.getByText(PROMPT_TITLE)).toHaveCount(0);
  // The dismissal is remembered for this session (sessionStorage, not a permanent
  // device flag).
  const flag = await page.evaluate(
    (key) => sessionStorage.getItem(key),
    DISMISS_KEY,
  );
  expect(flag).toBe("1");
  // It stays gone after a reload (the session, and its sessionStorage, survive).
  await page.reload();
  await expect(page.getByText(PROMPT_TITLE)).toHaveCount(0);
});

test("a fresh session can show the prompt again after a previous 'לא עכשיו'", async ({
  browser,
}) => {
  // Session one: dismiss the prompt.
  const ctx1 = await browser.newContext();
  const page1 = await ctx1.newPage();
  await seedEntered(page1);
  await page1.goto("/workouts");
  await page1.getByRole("button", { name: "לא עכשיו" }).click();
  await expect(page1.getByText(PROMPT_TITLE)).toHaveCount(0);
  await ctx1.close();

  // Session two (a fresh context = a new app entry / session): the prompt may
  // appear again because the dismissal was only session-level and no profile
  // exists yet.
  const ctx2 = await browser.newContext();
  const page2 = await ctx2.newPage();
  await seedEntered(page2);
  await page2.goto("/workouts");
  await expect(page2.getByText(PROMPT_TITLE)).toBeVisible();
  await ctx2.close();
});

test("'בוא נתחיל' opens the personal training profile", async ({ page }) => {
  await seedEntered(page);
  await page.goto("/workouts");
  await page.getByRole("button", { name: "בוא נתחיל" }).click();
  await expect(page).toHaveURL("http://localhost:3939/training-profile");
  await expect(
    page.getByRole("heading", { name: "פרופיל אימון אישי" }),
  ).toBeVisible();
  // The prompt does not also overlay the profile page.
  await expect(page.getByText(PROMPT_TITLE)).toHaveCount(0);
});

test("the prompt never covers the dashboard", async ({ page }) => {
  await seedEntered(page);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "פעולות מהירות" }),
  ).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.getByText(PROMPT_TITLE)).toHaveCount(0);
});

test("the prompt never appears on public info pages", async ({ page }) => {
  await seedEntered(page);
  await page.goto("/privacy");
  await expect(page.getByText(PROMPT_TITLE)).toHaveCount(0);
});

test("the prompt does not appear once a profile already exists", async ({
  page,
}) => {
  await seedEntered(page);
  await seedProfile(page);
  await page.goto("/workouts");
  await expect(page.getByText(PROMPT_TITLE)).toHaveCount(0);
});
