import { test, expect, type Page } from "@playwright/test";
import { workoutTotals } from "../lib/analytics";
import type { WorkoutSession } from "../lib/fitness-types";
import { personalRecords } from "../lib/progress-insights";
import { sessionMetrics, setMetrics } from "../lib/workout-metrics";
import { seedWelcomeSeen as seedBase, seedWater } from "./fixtures";

// QA for Workout History / Progress Polish — Phase 1
// (docs/WORKOUT_HISTORY_PROGRESS_POLISH.md). Runs against the :3939 server. We seed
// saved workouts into localStorage before load and assert the clarity pass over
// the workout history cards and the Progress screen's last-workout snapshot,
// WITHOUT touching workout/template/draft schemas, storage keys, save semantics,
// or any calculation beyond the weight×reps volume already shown elsewhere:
//   • no workouts → calm history empty state + calm /progress empty state;
//   • saved workouts appear in history with their counts;
//   • a bodyweight-only session hides the misleading "0 נפח" tile;
//   • /progress shows a clear "האימון האחרון שלך" snapshot once a workout exists;
//   • /progress last-workout snapshot stays calm when only other data exists;
//   • no horizontal overflow at 360px / 390px.

const WORKOUTS_KEY = "yfos:workouts";

const WEIGHTED_SESSION = {
  id: "w-weighted",
  date: "2026-06-15",
  title: "אימון גב",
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
};

const BODYWEIGHT_SESSION = {
  id: "w-bodyweight",
  date: "2026-06-16",
  title: "אימון ליבה",
  muscleGroups: ["core"],
  exercises: [
    {
      exerciseId: "plank",
      sets: [
        { setNumber: 1, weightKg: 0, reps: 0, completed: true },
        { setNumber: 2, weightKg: 0, reps: 0, completed: true },
      ],
    },
  ],
};

const VOLUME_LABEL = /נפח/;

async function seedWorkouts(page: Page, sessions: unknown[]) {
  await page.addInitScript(
    ({ key, value }) => {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        /* ignore */
      }
    },
    { key: WORKOUTS_KEY, value: sessions },
  );
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

test("with no workouts, the history empty state stays calm and clear", async ({
  page,
}) => {
  await seedBase(page);
  await page.goto("/workouts?tab=history");

  const history = page.getByRole("tabpanel");
  await expect(history.getByText("אין אימונים עדיין")).toBeVisible();
  // No history cards, and no misleading numbers.
  await expect(history.getByTestId("last-workout-summary")).toHaveCount(0);
});

test("with no data at all, /progress shows a calm empty state", async ({
  page,
}) => {
  await seedBase(page);
  await page.goto("/progress");

  await expect(page.getByText("אין עדיין נתונים להצגה")).toBeVisible();
});

test("a saved workout appears in history with its counts", async ({ page }) => {
  await seedBase(page);
  await seedWorkouts(page, [WEIGHTED_SESSION]);
  await page.goto("/workouts?tab=history");

  const history = page.getByRole("tabpanel");
  await expect(history.getByText("אימון גב").first()).toBeVisible();
  await expect(history.getByText(/1 תרגילים · 2 סטים/)).toBeVisible();
  // A weighted session DOES surface its volume.
  await expect(history.getByText(VOLUME_LABEL).first()).toBeVisible();
});

// Done, planned and unknown (legacy) sets side by side; the squat was only planned.
const MIXED_SESSION = {
  ...WEIGHTED_SESSION,
  id: "w-mixed",
  date: "2026-06-17",
  title: "אימון מעורב",
  exercises: [
    {
      exerciseId: "lat-pulldown",
      sets: [
        { setNumber: 1, weightKg: 42.5, reps: 10, completed: true },
        { setNumber: 2, weightKg: 90, reps: 8, completed: false },
        { setNumber: 3, weightKg: 95, reps: 8 },
        { setNumber: 4, weightKg: 40, reps: 5, completed: true },
      ],
    },
    { exerciseId: "squat", sets: [{ setNumber: 1, weightKg: 150, reps: 5, completed: false }] },
  ],
};
const LEGACY_SESSION = {
  ...WEIGHTED_SESSION,
  id: "w-legacy",
  date: "2026-06-10",
  title: "אימון ישן",
  exercises: [{ exerciseId: "bench-press", sets: [{ setNumber: 1, weightKg: 200, reps: 5 }] }],
};

test("metrics count completed sets only, the same way everywhere", () => {
  const all = [MIXED_SESSION, BODYWEIGHT_SESSION, WEIGHTED_SESSION, LEGACY_SESSION];
  const history = all as unknown as WorkoutSession[];
  const before = structuredClone(history);
  expect(sessionMetrics(history[0])).toMatchObject({
    exercises: 1,
    sets: 2,
    reps: 15,
    volumeKg: 625,
    top: { setNumber: 1, weightKg: 42.5 },
  });
  // Completed sets without numbers were done; unknown ones may not have been.
  expect(sessionMetrics(history[1])).toMatchObject({ exercises: 1, sets: 2, volumeKg: 0 });
  expect(sessionMetrics(history[3])).toEqual({
    exercises: 0,
    sets: 0,
    reps: 0,
    volumeKg: 0,
    top: null,
  });
  expect(setMetrics([])).toEqual({ sets: 0, reps: 0, volumeKg: 0, top: null });
  // 625 + 0 + (400 + 360) + 0; sessions are still counted as saved.
  expect(workoutTotals(history)).toMatchObject({
    totalWorkouts: 4,
    totalSets: 6,
    totalReps: 33,
    totalVolumeKg: 1385,
  });
  expect(personalRecords(history)).toEqual([
    { exerciseId: "lat-pulldown", topWeightKg: 45, reps: 8, date: "2026-06-15" },
  ]);
  expect(history).toEqual(before);
});

test("history and progress show completed sets only and keep the records", async ({ page }) => {
  const stored = [LEGACY_SESSION, MIXED_SESSION];
  await seedBase(page);
  await seedWorkouts(page, stored);
  await page.goto("/workouts?tab=history");
  const history = page.getByRole("tabpanel");
  await expect(history.getByText('1 תרגילים · 2 סטים · נפח 625 ק"ג')).toBeVisible();
  await expect(history.getByText("אין סטים שסומנו כבוצעו")).toHaveCount(1);
  await history.getByRole("button", { name: /אימון מעורב/ }).click();
  await expect(history.getByText('2 × עד 42.5 ק"ג')).toBeVisible();
  await expect(history.getByText("לא סומן כבוצע")).toHaveCount(1);

  await page.goto("/progress");
  await expect(page.getByTestId("last-workout-summary").getByText("625").first()).toBeVisible();
  await expect(page.getByText(/^42\.5\s*ק"ג$/)).toBeVisible();
  for (const planned of [/150\s*ק"ג/, /200\s*ק"ג/, /9[05]\s*ק"ג/]) {
    await expect(page.getByText(planned)).toHaveCount(0);
  }
  expect(
    await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), WORKOUTS_KEY),
  ).toEqual(stored);
});

test("a bodyweight-only session hides the misleading volume tile", async ({
  page,
}) => {
  await seedBase(page);
  await seedWorkouts(page, [BODYWEIGHT_SESSION]);
  await page.goto("/workouts?tab=history");

  const history = page.getByRole("tabpanel");
  await expect(history.getByText("אימון ליבה").first()).toBeVisible();
  await expect(history.getByText("תרגילים").first()).toBeVisible();
  // No "0 נפח" anywhere on the bodyweight card.
  await expect(history.getByText(VOLUME_LABEL)).toHaveCount(0);
});

test("/progress shows a clear last-workout snapshot once a workout exists", async ({
  page,
}) => {
  await seedBase(page);
  await seedWorkouts(page, [WEIGHTED_SESSION]);
  await page.goto("/progress");

  await expect(
    page.getByRole("heading", { name: "האימון האחרון שלך" }),
  ).toBeVisible();
  const summary = page.getByTestId("last-workout-summary");
  await expect(summary).toBeVisible();
  await expect(summary.getByText("אימון גב")).toBeVisible();
  // Honest lifetime roll-ups, no comparison claims.
  await expect(summary.getByText("סטים שבוצעו")).toBeVisible();
  await expect(summary.getByText("נפח כולל")).toBeVisible();
  // The careful "based on workouts saved on this device" copy is present.
  await expect(
    page.getByText("נתוני ההתקדמות מבוססים על האימונים ששמרת במכשיר."),
  ).toBeVisible();
});

test("/progress last-workout snapshot stays calm when only other data exists", async ({
  page,
}) => {
  // Water logged but no workouts: the page has data, but the last-workout
  // snapshot explains what will appear here instead of inventing numbers.
  await seedWater(page, 750);
  await page.goto("/progress");

  const summary = page.getByTestId("last-workout-summary");
  await expect(summary).toBeVisible();
  await expect(
    summary.getByText("כאן תופיע ההיסטוריה אחרי שתסיים אימון ראשון."),
  ).toBeVisible();
});

for (const width of [360, 390]) {
  test(`no horizontal overflow on /progress at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await seedBase(page);
    await seedWorkouts(page, [WEIGHTED_SESSION, BODYWEIGHT_SESSION]);
    await page.goto("/progress");

    await expect(page.getByTestId("last-workout-summary")).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test(`no horizontal overflow on /workouts history at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 740 });
    await seedBase(page);
    await seedWorkouts(page, [WEIGHTED_SESSION, BODYWEIGHT_SESSION]);
    await page.goto("/workouts?tab=history");

    await expect(page.getByRole("tabpanel").getByText("אימון גב").first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
}
