import { test, expect, type Page } from "@playwright/test";
import { seedWelcomeSeen as seedBase } from "./fixtures";

// QA for Workout Recommendation V1 (docs/WORKOUT_RECOMMENDATION_V1.md). Runs
// against the :3939 server. We seed localStorage before load and assert
// the deterministic, local-only recommendation layer that maps the saved
// personal profile onto ONE existing template:
//   • no / partial profile  → no recommendation and no prompt on the hub;
//   • profile + templates   → one template row is marked as recommended, and
//     starting it runs the normal start flow.
// No schema / storage key / profile / template behaviour is changed by this pass.

const PROFILE_KEY = "yfos:personal-profile:v1";
const TEMPLATES_KEY = "yfos:workout-templates:v1";

// A complete profile: beginner, 3×/week, gym, strength — maps strongly to a
// broad full-body template.
const COMPLETE_PROFILE = {
  goal: "להתחזק",
  location: "חדר כושר",
  weeklyFrequency: "3 פעמים",
  workoutDuration: "45–60 דקות",
  experience: "מתחיל",
  equipment: ["מכון מלא"],
  trainingPreference: "מאוזן",
  guidanceStyle: "המלצה לפי המטרה שלי",
  updatedAt: "2026-06-10T00:00:00.000Z",
};

// A broad "Full Body" template + a narrow single-group split. The beginner /
// low-frequency / strength profile should deterministically prefer Full Body.
const TWO_TEMPLATES = [
  {
    id: "tpl-full",
    title: "Full Body",
    muscleGroups: ["legs", "chest", "back", "shoulders", "core"],
    exerciseIds: ["squat", "bench-press", "bent-over-row", "shoulder-press", "plank"],
    defaultSetCount: 3,
    createdAt: "2026-06-01T08:00:00.000Z",
  },
  {
    id: "tpl-split",
    title: "גב בלבד",
    muscleGroups: ["back"],
    exerciseIds: ["lat-pulldown"],
    defaultSetCount: 3,
    createdAt: "2026-06-01T08:00:00.000Z",
  },
];

async function seedProfile(page: Page, profile: unknown) {
  await page.addInitScript(
    ({ key, value }) => {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        /* ignore */
      }
    },
    { key: PROFILE_KEY, value: profile },
  );
}

async function seedTemplates(page: Page, templates: unknown) {
  await page.addInitScript(
    ({ key, value }) => {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        /* ignore */
      }
    },
    { key: TEMPLATES_KEY, value: templates },
  );
}

const PARTIAL_PROFILE = {
  goal: "להתחזק",
  experience: "מתחיל",
  updatedAt: "2026-06-10T00:00:00.000Z",
};

for (const [name, profile] of [
  ["no", null],
  ["an incomplete", PARTIAL_PROFILE],
] as const) {
  test(`${name} profile → templates carry no recommendation`, async ({ page }) => {
    await seedBase(page);
    if (profile) await seedProfile(page, profile);
    await seedTemplates(page, TWO_TEMPLATES);
    await page.goto("/workouts?tab=templates");
    await expect(page.getByRole("tabpanel").getByRole("listitem")).toHaveCount(2);
    await expect(page.getByTestId("recommended-template")).toHaveCount(0);
  });
}

test("profile + templates → the matching template is marked and starts", async ({
  page,
}) => {
  await seedBase(page);
  await seedProfile(page, COMPLETE_PROFILE);
  await seedTemplates(page, TWO_TEMPLATES);
  await page.goto("/workouts?tab=templates");

  // The broad Full Body wins over the narrow split.
  const row = page
    .getByRole("listitem")
    .filter({ has: page.getByTestId("recommended-template") });
  await expect(row).toHaveCount(1);
  await expect(row.getByRole("heading", { name: "Full Body" })).toBeVisible();
  await expect(row.getByText(/מומלץ לך · /)).toBeVisible();

  await row.getByRole("button", { name: "התחל אימון: Full Body" }).click();
  await expect(page.locator("#workout-title")).toHaveValue("Full Body");
  await expect(page.getByTestId("recommendation-start-notice")).toBeVisible();
});

test("the profile saved summary shows a compact recommendation block", async ({
  page,
}) => {
  await seedBase(page);
  await seedProfile(page, COMPLETE_PROFILE);
  await seedTemplates(page, TWO_TEMPLATES);
  await page.goto("/training-profile");

  // Saved summary state renders the compact block linking to /workouts.
  await expect(page.getByText("המלצת אימון מחכה לך")).toBeVisible();
  const open = page.getByRole("link", {
    name: /המלצת אימון מחכה לך: Full Body/,
  });
  await expect(open).toBeVisible();
  await expect(open).toHaveAttribute("href", "/workouts?tab=templates");
});
