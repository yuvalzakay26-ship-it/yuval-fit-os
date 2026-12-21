import { expect, type Page } from "@playwright/test";

// Shared E2E setup helpers (System Optimization Phase 2B). These extract the
// high-confidence, byte-identical setup that was copy-pasted across the suite —
// welcome / entered seeding, the water-day seed, the wizard "advance to summary"
// loop, and the today-date string. Each helper is deliberately small, explicit,
// and named after the product state it sets up, so a spec still reads like the
// behaviour it pins. No runtime app code, schemas, storage keys, copy, or
// assertions are changed by this file — it only relocates duplicated test setup.
//
// All seeds run BEFORE app scripts (page.addInitScript), matching the originals.
// Specs that are *testing* a given key keep their own local constant for the
// assertion; the helpers only reproduce the exact literals the originals used.

/**
 * Today's date as YYYY-MM-DD in local time — the key format the app stores its
 * per-day logs (food / water / supplements / gym) under. Was copied verbatim
 * across the celebration and Today specs.
 */
export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

/**
 * A visitor for whom no overlay can intercept clicks: welcome not requested and the
 * optional profile prompt already dismissed this session. For specs that are NOT
 * exercising onboarding and just need a working app surface.
 */
export async function seedWelcomeSeen(page: Page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem("yfos:welcome-seen:v1", "1");
      sessionStorage.setItem("yfos:profile-onboarding-dismissed-session:v1", "1");
    } catch {
      /* ignore */
    }
  });
}

/**
 * A returning visitor with no profile who has NOT dismissed the optional profile
 * prompt, so the prompt is the surface under test on any non-dashboard route.
 */
export async function seedEntered(page: Page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem("yfos:welcome-seen:v1", "1");
    } catch {
      /* ignore */
    }
  });
}

/**
 * Seed today's water log + a clean goal in localStorage before load. The seeded
 * total maps directly to a percentage against the goal (default 2000ml). Was
 * byte-identical in water-goal-states and water-reset.
 */
export async function seedWater(page: Page, totalMl: number, goalMl = 2000) {
  await page.addInitScript(
    ({ goal, total, date }) => {
      try {
        localStorage.setItem("yfos:welcome-seen:v1", "1");
        sessionStorage.setItem("yfos:profile-onboarding-dismissed-session:v1", "1");
        localStorage.setItem(
          "yfos:settings",
          JSON.stringify({ waterGoalMl: goal }),
        );
        localStorage.setItem(
          "yfos:water-logs:v1",
          JSON.stringify([
            {
              date,
              totalMl: total,
              entries: [
                {
                  id: "seed-1",
                  amountMl: total,
                  createdAt: new Date(`${date}T08:00:00.000Z`).toISOString(),
                },
              ],
            },
          ]),
        );
      } catch {
        /* ignore */
      }
    },
    { goal: goalMl, total: totalMl, date: todayISO() },
  );
}

/**
 * Click "הבא" / "לסיכום" until the training-profile wizard reaches the summary
 * (the "שמור פרופיל" save button), or stops at a required step whose advance
 * button is still disabled (a missing answer). Bounded so a stuck wizard fails
 * loudly rather than hanging. Shared by training-profile and scroll-lock, which
 * both walked this same loop.
 */
export async function advanceWizardToSummary(page: Page) {
  for (let i = 0; i < 15; i++) {
    if (await page.getByRole("button", { name: "שמור פרופיל" }).count()) return;
    const next = page.getByRole("button", { name: "הבא", exact: true });
    const toSummary = page.getByRole("button", { name: "לסיכום" });
    if (await next.count()) {
      if (await next.isDisabled()) return; // gated on a required answer
      await next.click();
    } else if (await toSummary.count()) {
      if (await toSummary.isDisabled()) return;
      await toSummary.click();
    } else break;
  }
}

/**
 * Wait until the page is either genuinely scrolled past the top or simply fits
 * the viewport — a deterministic replacement for a fixed `waitForTimeout` after
 * an instant scroll-to-bottom (the app uses CSS `scroll-behavior: smooth`, so the
 * scroll position settles asynchronously). Polls instead of sleeping a fixed
 * duration.
 */
export async function expectScrolledOrFits(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.scrollY > 0 ||
          document.documentElement.scrollHeight <= window.innerHeight,
      ),
    )
    .toBe(true);
}

/** Finish the active workout, confirming when some sets aren't marked as done. */
export async function finishWorkout(page: Page) {
  await page.getByRole("button", { name: "סיים ושמור אימון" }).click();
  const confirm = page.getByRole("dialog", { name: "לסיים את האימון?" });
  if (await confirm.isVisible()) {
    await confirm.getByRole("button", { name: "סיים ושמור" }).click();
  }
}

/** Mark the active workout's first set as done. */
export async function markFirstSet(page: Page) {
  const check = page.getByRole("button", { name: "סימון סט כבוצע" }).first();
  // Taps right after the screen appears are ignored (see useGhostTapGuard).
  await expect(async () => {
    if ((await check.getAttribute("aria-pressed")) !== "true") await check.click();
    await expect(check).toHaveAttribute("aria-pressed", "true", { timeout: 200 });
  }).toPass({ timeout: 5000 });
}
