import { test, expect, type Page } from "@playwright/test";
import { fromActiveWorkoutDraft } from "../lib/active-workout-draft";
import {
  adjustRest,
  formatClock,
  pauseRest,
  restRemaining,
  restoreRest,
  resumeRest,
  startRest,
} from "../lib/rest-timer";
import { lastFilledSets, lastPerformance } from "../lib/analytics";
import type { WorkoutSession } from "../lib/fitness-types";
import { finishWorkout, seedWelcomeSeen } from "./fixtures";

// The active workout screen (docs/SMART_WORKOUT.md): set logging against the last
// session, exercise navigation, rest timer, recovery and finishing.

const DRAFT_KEY = "yfos:active-workout-draft:v1";
const NOW = new Date("2026-12-23T10:00:00");

const set = (setNumber: number, weightKg: number, reps: number, completed = false) => ({
  setNumber,
  weightKg,
  reps,
  completed,
});
const TEMPLATE = {
  id: "tpl-1",
  title: "אימון מלא",
  muscleGroups: ["back", "chest", "legs"],
  exerciseIds: ["lat-pulldown", "bench-press", "squat"],
  defaultSetCount: 2,
  createdAt: "2026-06-01T08:00:00.000Z",
};
const DRAFT = {
  version: 1,
  updatedAt: NOW.toISOString(),
  title: "אימון מלא",
  templateId: "tpl-1",
  entries: TEMPLATE.exerciseIds.map((exerciseId) => ({
    exerciseId,
    sets: [set(1, 0, 0), set(2, 0, 0)],
  })),
};
// Set 1 of the last session was left empty, so only set 2 has a previous value.
const HISTORY = [
  {
    id: "w1",
    date: "2026-12-20",
    title: "אימון קודם",
    muscleGroups: ["back", "chest"],
    exercises: [
      { exerciseId: "lat-pulldown", sets: [set(1, 40, 12, true), set(2, 42.5, 10, true)] },
      { exerciseId: "bench-press", sets: [set(1, 0, 0), set(2, 60, 8, true)] },
    ],
  },
];

async function open(page: Page, extra: Record<string, unknown> = {}) {
  await page.clock.install({ time: NOW });
  await seedWelcomeSeen(page);
  await page.addInitScript(
    (entries) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, JSON.stringify(v));
    },
    {
      "yfos:workout-templates:v1": [TEMPLATE],
      "yfos:workouts": HISTORY,
      [DRAFT_KEY]: DRAFT,
      ...extra,
    },
  );
  await page.goto("/workouts");
  await resume(page);
}
async function resume(page: Page) {
  await page.getByRole("button", { name: "המשך אימון" }).click();
  await expect(page.locator("#workout-title")).toBeVisible();
  // Taps right after the screen appears are ignored (see useGhostTapGuard).
  await page.waitForTimeout(450);
}

const read = (page: Page, key: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), key);
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
// Cards by position: 0 = lat-pulldown, 1 = bench-press, 2 = squat.
const card = (page: Page, i: number) => page.locator("section[data-done]").nth(i);
const toggle = (page: Page, i: number) => card(page, i).locator("button[aria-expanded]:not([aria-haspopup])");
const check = (page: Page, i: number, setIndex: number) =>
  card(page, i).getByRole("button", { name: "סימון סט כבוצע" }).nth(setIndex);
const rest = (page: Page) => page.getByRole("timer", { name: "זמן מנוחה" });
const restBar = (page: Page) => page.getByRole("region", { name: "טיימר מנוחה" });
const dock = (page: Page) => page.locator("[data-workout-dock]");
// Controls that just appeared ignore taps for a moment (see useGhostTapGuard).
const settle = (page: Page) => page.waitForTimeout(450);
const elapsed = (page: Page) => page.getByRole("timer", { name: "זמן אימון" });

async function expectOpen(page: Page, expected: boolean[]) {
  for (const [i, value] of expected.entries()) {
    await expect(toggle(page, i)).toHaveAttribute("aria-expanded", String(value));
  }
}

/* --------------------------------- Timing -------------------------------- */

test("rest timer arithmetic is timestamp based", () => {
  const t0 = 1_000_000;
  const running = startRest(90, t0);
  expect(restRemaining(running, t0 + 30_000)).toBe(60_000);
  expect(restRemaining(running, t0 + 500_000)).toBe(0);
  // A clock moved backwards never shows more than the full rest.
  expect(restRemaining(running, t0 - 60_000)).toBe(90_000);
  const paused = pauseRest(running, t0 + 30_000);
  expect(restRemaining(paused, t0 + 999_000)).toBe(60_000);
  expect(restRemaining(resumeRest(paused, t0 + 999_000), t0 + 1_009_000)).toBe(50_000);
  // ±15 s changes the total too, so the time already rested stays counted.
  expect(adjustRest(running, 15, t0 + 30_000)).toEqual({ seconds: 105, endsAt: t0 + 105_000 });
  expect(adjustRest(paused, -15, t0)).toEqual({ seconds: 75, pausedMs: 45_000 });
  expect(restRemaining(adjustRest(startRest(600, t0), 15, t0), t0)).toBe(600_000);
  expect(restoreRest(running, t0 + 10_000)).toEqual(running);
  for (const bad of [null, 5, {}, { seconds: 90 }, { seconds: 90, endsAt: t0 - 1 }]) {
    expect(restoreRest(bad, t0)).toBeNull();
  }
  expect([formatClock(5), formatClock(90), formatClock(3725)]).toEqual(["0:05", "1:30", "1:02:05"]);
});

test("a resumed draft keeps its clock, but not hours of abandonment", () => {
  const start = NOW.getTime();
  const minute = 60_000;
  const draft = {
    ...DRAFT,
    startedAt: start,
    updatedAt: new Date(start + 20 * minute).toISOString(),
  };
  // Closed for 10 minutes: they count.
  expect(fromActiveWorkoutDraft(draft, start + 30 * minute).startedAt).toBe(start);
  // Picked up the next day: continues from 20 minutes.
  const nextDay = start + 24 * 60 * minute;
  expect(nextDay - fromActiveWorkoutDraft(draft, nextDay).startedAt!).toBe(20 * minute);
  expect(fromActiveWorkoutDraft({ ...DRAFT }, nextDay).startedAt).toBeUndefined();
});

test("a workout's date is the day it began", () => {
  const late = new Date(2026, 11, 26, 23, 30).getTime(); // Saturday night
  const hour = 3_600_000;
  const entries = (completed: boolean) => [
    { exerciseId: "squat", sets: [{ setNumber: 1, weightKg: 80, reps: 5, completed }] },
  ];
  const at = (now: number, done: boolean, extra = {}) =>
    fromActiveWorkoutDraft(
      { ...DRAFT, startedAt: late, updatedAt: new Date(late + 60_000).toISOString(), entries: entries(done), ...extra },
      now,
    ).startedOn;
  expect(at(late + hour, true)).toBe("2026-12-26");
  // Finished the next morning: still Saturday's. Never started training: today's.
  expect(at(late + 10 * hour, true)).toBe("2026-12-26");
  expect(at(late + 10 * hour, false)).toBe("2026-12-27");
  // The stored date survives a clock that was moved forward.
  expect(at(late + 40 * hour, true, { startedAt: late + 30 * hour, startedOn: "2026-12-26" })).toBe("2026-12-26");
  expect(at(late + hour, true, { startedAtUnknown: true })).toBeUndefined();
});

/* --------------------------------- Header -------------------------------- */

test("header: rename, set count, elapsed time and autosave survive a reopen", async ({
  page,
}) => {
  await open(page);
  await expect(elapsed(page)).toHaveText(/^0:0\d$/);
  await page.clock.runFor("02:05");
  await expect(elapsed(page)).toHaveText(/^2:0[5-9]$/);
  await page.locator("#workout-title").fill("שם חדש");
  await check(page, 0, 0).click();
  await expect(page.getByText("1/6 סטים")).toBeVisible();
  await page.clock.runFor(1000);
  await expect(page.getByRole("region", { name: "אימון פעיל" }).getByText("נשמר")).toBeVisible();

  await page.clock.fastForward("10:00");
  await page.reload();
  await resume(page);
  await expect(page.locator("#workout-title")).toHaveValue("שם חדש");
  await expect(elapsed(page)).toHaveText(/^12:0\d$/);
});

test("header: a failed autosave is reported", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await page.locator("#workout-title").fill("לא יישמר");
  await page.clock.runFor(1000);
  await expect(page.getByText("לא נשמר", { exact: true })).toBeVisible();
});

/* ------------------------------- Set logging ------------------------------ */

test("previous values show per set and copy without completing it", async ({ page }) => {
  await open(page);
  const copy = card(page, 0).getByRole("button", { name: /^העתק ביצוע קודם/ });
  await expect(copy).toHaveText(["40×12", "42.5×10"]);
  await copy.nth(1).click();
  const inputs = card(page, 0).locator("input[inputmode]");
  await expect(inputs.nth(2)).toHaveValue("42.5");
  await expect(inputs.nth(3)).toHaveValue("10");
  await expect(inputs.nth(0)).toHaveValue("");
  await expect(check(page, 0, 1)).toHaveAttribute("aria-pressed", "false");
  // Still editable, and a finished set can't be overwritten by a stray tap.
  await inputs.nth(2).fill("45");
  await check(page, 0, 1).click();
  await expect(copy.nth(1)).toBeDisabled();
  await expect(inputs.nth(2)).toHaveValue("45");

  // The skipped first set leaves a gap; set 2 keeps its own value.
  await toggle(page, 1).click();
  await expect(
    card(page, 1).getByRole("button", { name: /^העתק ביצוע קודם/ }),
  ).toHaveAccessibleName('העתק ביצוע קודם לסט 2: 60 ק"ג, 8 חזרות');
  await expect(card(page, 1).getByText("אין ביצוע קודם", { exact: true })).toHaveCount(1);
  await expect(card(page, 1).getByText("יום ראשון, 20 בדצמבר")).toBeVisible();
  // Never done before: the column stays, with a dash per set.
  await toggle(page, 2).click();
  await expect(card(page, 2).getByText("קודם", { exact: true })).toBeVisible();
  await expect(card(page, 2).getByText("–", { exact: true })).toHaveCount(2);
  await expect(card(page, 2).getByRole("button", { name: /^העתק/ })).toHaveCount(0);

  await card(page, 2).getByRole("button", { name: "הוספת סט" }).click();
  await expect(card(page, 2).locator("input[inputmode]")).toHaveCount(6);
  // Removing takes a second tap, in a menu that closes without doing anything.
  await card(page, 2).getByRole("button", { name: "אפשרויות לסט 1" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(card(page, 2).locator("input[inputmode]")).toHaveCount(6);
  await card(page, 2).getByRole("button", { name: "אפשרויות לסט 1" }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "qa/screens/smart-menu.png" });
  await page.getByRole("menuitem", { name: "הסרת סט 1" }).click();
  await expect(card(page, 2).locator("input[inputmode]")).toHaveCount(4);
  await card(page, 2).getByRole("button", { name: /^אפשרויות לתרגיל/ }).click();
  await page.getByRole("menuitem", { name: "הסרת תרגיל" }).click();
  await expect(page.locator("section[data-done]")).toHaveCount(2);
});

// Newest first. The last session only planned the squat; its bench has a gap and a
// set from before completion was recorded.
const MIXED_HISTORY = [
  {
    ...HISTORY[0],
    id: "w3",
    date: "2026-12-22",
    exercises: [
      {
        exerciseId: "bench-press",
        sets: [
          set(1, 70, 5),
          set(2, 60, 8, true),
          { setNumber: 3, weightKg: 65, reps: 6 },
          { ...set(4, 65, 6), completed: "true" },
        ],
      },
      { exerciseId: "squat", sets: [set(1, 120, 5), set(2, 120, 5)] },
    ],
  },
  {
    ...HISTORY[0],
    id: "w2",
    date: "2026-12-20",
    exercises: [
      { exerciseId: "squat", sets: [set(1, 100, 5), set(2, 90, 6, true)] },
      { exerciseId: "lat-pulldown", sets: [{ setNumber: 1, weightKg: 40, reps: 12 }] },
    ],
  },
];

test("only explicitly completed sets count as a performance", () => {
  const history = MIXED_HISTORY as unknown as WorkoutSession[];
  const bench = lastPerformance(history, "bench-press")!;
  expect(bench.sets).toEqual([set(2, 60, 8, true)]);
  expect([bench.topWeightKg, bench.totalSets]).toEqual([60, 1]);
  const squat = lastPerformance(history, "squat")!;
  expect([squat.date, squat.sets]).toEqual(["2026-12-20", [set(2, 90, 6, true)]]);
  expect(lastPerformance(history, "lat-pulldown")).toBeNull();
  // Prefilling a new workout still starts from everything that was filled.
  expect(lastFilledSets(history, "squat")).toHaveLength(2);
});

test("previous column: planned and legacy sets show a dash, records stay as saved", async ({
  page,
}) => {
  // Stored oldest first. A second session on the same day is the more recent one.
  const later = {
    ...HISTORY[0],
    id: "w4",
    date: "2026-12-22",
    exercises: [{ exerciseId: "bench-press", sets: [set(1, 72.5, 4), set(2, 62.5, 7, true)] }],
  };
  const stored = [MIXED_HISTORY[1], MIXED_HISTORY[0], later];
  await open(page, { "yfos:workouts": stored });
  const copies = (i: number) => card(page, i).getByRole("button", { name: /^העתק ביצוע קודם/ });

  await expect(card(page, 0).getByText("–", { exact: true })).toHaveCount(2);
  await expect(copies(0)).toHaveCount(0);
  await expect(card(page, 0).getByText("אין עדיין ביצוע קודם לתרגיל הזה")).toBeVisible();
  await toggle(page, 1).click();
  await expect(copies(1)).toHaveAccessibleName('העתק ביצוע קודם לסט 2: 62.5 ק"ג, 7 חזרות');
  await expect(card(page, 1).getByText("–", { exact: true })).toHaveCount(1);
  await toggle(page, 2).click();
  await expect(copies(2)).toHaveAccessibleName('העתק ביצוע קודם לסט 2: 90 ק"ג, 6 חזרות');
  await expect(card(page, 2).getByText("יום ראשון, 20 בדצמבר")).toBeVisible();

  await finishWorkout(page);
  await expect(page.getByTestId("workout-completion")).toBeVisible();
  expect((await read(page, "yfos:workouts")).slice(0, 3)).toEqual(stored);
});

test("decimals can be typed, and a copy replaces them", async ({ page }) => {
  await open(page);
  const weight = card(page, 0).locator("input[inputmode]").first();
  await weight.click();
  await page.keyboard.type("0.5");
  await expect(weight).toHaveValue("0.5");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("42.5");
  await expect(weight).toHaveValue("42.5");
  await copyLast(page, 0);
  await expect(weight).toHaveValue("40");
});

test("exercise preview: closing it leaves the workout as it was", async ({ page }) => {
  await open(page);
  await card(page, 0).locator("input[inputmode]").nth(2).fill("55");
  await copyLast(page, 0);
  await check(page, 0, 0).click();
  await expect(rest(page)).toHaveText("1:30");
  await toggle(page, 2).click();
  await page.waitForTimeout(500);
  const scroll = () => page.evaluate(() => window.scrollY);
  const before = await scroll();
  expect(before).toBeGreaterThan(0);

  const thumbnail = card(page, 2).getByRole("button", { name: /^תמונה והוראות/ });
  const dialog = page.getByRole("dialog");
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (dark) => document.documentElement.classList.toggle("dark", dark),
      theme === "dark",
    );
    await thumbnail.click();
    await expect(dialog.getByRole("img")).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "הוראות ביצוע" })).toBeVisible();
    await expect(dialog.getByRole("listitem").first()).toBeVisible();
    await expect
      .poll(() =>
        dialog.getByRole("img").evaluate((img) => (img as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(300);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `qa/screens/smart-preview-${theme}.png` });
    if (theme === "light") {
      await page.clock.runFor("00:20");
      await dialog.getByRole("button", { name: "סגור תמונה" }).click();
    } else await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    expect(await scroll()).toBe(before);
  }
  await expect(rest(page)).toHaveText(/^1:(10|0\d)$/);
  await expectOpen(page, [false, false, true]);
  await toggle(page, 0).click();
  await expect(card(page, 0).locator("input[inputmode]").nth(2)).toHaveValue("55");
  await expect(check(page, 0, 0)).toHaveAttribute("aria-pressed", "true");
});

/* ------------------------------- Navigation ------------------------------- */

test("the active exercise is open and moves on; manual choices stay", async ({ page }) => {
  await open(page);
  await expectOpen(page, [true, false, false]);

  // Finishing an exercise opens the next one.
  await check(page, 0, 0).click();
  await check(page, 0, 1).click();
  await expectOpen(page, [false, true, false]);
  await expect(card(page, 0)).toHaveAttribute("data-done", "true");
  await expect(card(page, 0).getByText("הושלם")).toBeVisible();

  // Jumping ahead: the tapped card stays under the finger as the other closes.
  const before = (await toggle(page, 2).boundingBox())!.y;
  await toggle(page, 2).click();
  await expectOpen(page, [false, false, true]);
  const after = (await toggle(page, 2).boundingBox())!.y;
  expect(after).toBeLessThanOrEqual(before + 1);

  // Finishing it returns to the skipped one; the card opened by hand stays open.
  await check(page, 2, 0).click();
  await check(page, 2, 1).click();
  await expectOpen(page, [false, true, true]);
  await toggle(page, 2).click();
  await toggle(page, 1).click();
  await expectOpen(page, [false, false, false]);
  await button(page, "פתח הכל").click();
  await expectOpen(page, [true, true, true]);
});

test("reordering keeps every value with its exercise", async ({ page }) => {
  await open(page);
  await card(page, 0).locator("input[inputmode]").first().fill("50");
  await check(page, 0, 0).click();
  await button(page, "סדר תרגילים").click();
  await button(page, /^שינוי מיקום/).first().press("End");
  await button(page, "סיום סידור").click();
  await page.clock.runFor(1000);
  const { entries } = await read(page, DRAFT_KEY);
  expect(entries.map((e: { exerciseId: string }) => e.exerciseId)).toEqual([
    "bench-press",
    "squat",
    "lat-pulldown",
  ]);
  expect(entries[2].sets[0]).toEqual(set(1, 50, 0, true));
});

/* ------------------------------- Rest timer ------------------------------- */

// Real touch and real passing time: one tap on "done" and nothing else.
for (const [name, extra] of Object.entries({
  "no saved preference": {},
  "legacy automatic rest off": {
    "yfos:settings": { theme: "light", restTimer: { seconds: 90, autoStart: false } },
  },
  "the only set so far": {
    [DRAFT_KEY]: { ...DRAFT, entries: [{ exerciseId: "squat", sets: [set(1, 0, 0)] }] },
  },
})) {
  test(`rest: one touch on done starts a running countdown (${name})`, async ({ page }) => {
    await open(page, extra);
    await expect(restBar(page)).toHaveCount(0);
    await card(page, 0).locator("input[inputmode]").nth(1).tap();
    await page.keyboard.type("8");
    await expect(restBar(page)).toHaveCount(0);
    await check(page, 0, 0).tap();
    await expect(rest(page)).toHaveText(/^1:(30|29)$/);
    await expect(button(page, "השהה מנוחה")).toBeVisible();
    await page.waitForTimeout(3000);
    await expect(rest(page)).toHaveText(/^1:2[4-7]$/);
  });
}

test("rest: configure, start, pause, resume, adjust and skip", async ({ page }) => {
  await open(page);
  await check(page, 0, 0).click();
  await expect(rest(page)).toHaveCount(0); // An empty set.
  // Idle: no countdown and no duration anywhere in the bar.
  await expect(dock(page)).not.toContainText(/\d/);

  await button(page, "הגדרות אימון").click();
  await button(page, "הוסף 15 שניות").click();
  // Automatic rest is not optional, and there is no manual start.
  await expect(page.getByRole("checkbox", { name: /אוטומטית/ })).toHaveCount(0);
  await expect(button(page, "התחל מנוחה")).toHaveCount(0);
  expect((await read(page, "yfos:settings")).restTimer.seconds).toBe(105);

  await card(page, 0).locator("input[inputmode]").nth(3).fill("10");
  await check(page, 0, 1).click();
  await expect(rest(page)).toHaveText("1:45");
  // The settings panel gave way to the countdown.
  await settle(page);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await page.clock.runFor("00:15");
  await expect(rest(page)).toHaveText("1:30");
  await button(page, "השהה מנוחה").click();
  await page.clock.runFor("05:00");
  await expect(rest(page)).toHaveText("1:30");
  await button(page, "המשך מנוחה").click();
  await page.clock.runFor("00:30");
  await expect(rest(page)).toHaveText("1:00");
  await button(page, "הוסף 15 שניות").click();
  await expect(rest(page)).toHaveText("1:15");
  for (let i = 0; i < 4; i++) await button(page, "הפחת 15 שניות").click();
  await expect(rest(page)).toHaveText("0:15");
  await expect(button(page, "הפחת 15 שניות")).toBeDisabled();
  // Only this rest changed, not the preference.
  expect((await read(page, "yfos:settings")).restTimer.seconds).toBe(105);
  await button(page, "דלג על מנוחה").click();
  await expect(restBar(page)).toHaveCount(0);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await settle(page);

  // Un-marking a set doesn't start a rest.
  await toggle(page, 0).click();
  await check(page, 0, 0).click();
  await expect(rest(page)).toHaveCount(0);
});

test("rest: right after backgrounding and reopening, gone once it is over", async ({
  page,
}) => {
  await open(page);
  await copyLast(page, 0);
  await check(page, 0, 0).click();
  await page.clock.runFor(1000);
  // Timers don't fire in the background: the clock jumps, then the app returns.
  await page.clock.fastForward("00:29");
  await expect(rest(page)).toHaveText("1:00");

  await page.reload();
  await page.clock.fastForward("00:20");
  await resume(page);
  await expect(rest(page)).toHaveText(/^0:(40|39)$/);
  await page.clock.fastForward("00:45");
  // It says so briefly, then hides itself.
  await expect(restBar(page)).toContainText("המנוחה הסתיימה");
  await expect(rest(page)).toHaveCount(0);
  await expect(button(page, "דלג על מנוחה")).toHaveCount(0);
  await page.clock.runFor(4500);
  await expect(restBar(page)).toHaveCount(0);

  await page.reload();
  await resume(page);
  await expect(rest(page)).toHaveCount(0);
});

/** Rest preferences plus a fake speaker and vibrator that count their use. */
async function openWithAlerts(page: Page, prefs: object = {}, extra: object = {}) {
  await page.addInitScript(() => {
    const w = window as unknown as { beeps: number; buzzes: number };
    w.beeps = 0;
    w.buzzes = 0;
    const node = () => ({ connect: (next: unknown) => next });
    class FakeAudio {
      state = "running";
      currentTime = 0;
      destination = {};
      resume = async () => {};
      createGain = () => ({
        ...node(),
        gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      });
      createOscillator = () => ({
        ...node(),
        frequency: { value: 0 },
        start: (at: number) => {
          if (at === 0) w.beeps++; // One alert is several tones; count the first.
        },
        stop() {},
      });
    }
    Object.assign(window, { AudioContext: FakeAudio });
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      value: () => {
        w.buzzes++;
        return true;
      },
    });
  });
  await open(page, {
    "yfos:settings": { theme: "light", restTimer: { seconds: 30, ...prefs } },
    ...extra,
  });
}
const alerts = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { beeps: number; buzzes: number };
    return [w.beeps, w.buzzes];
  });
const copyLast = (page: Page, i: number) =>
  card(page, 0).getByRole("button", { name: /^העתק ביצוע קודם/ }).nth(i).click();

test("auto-rest starts only when a filled set is marked, and is undone with it", async ({
  page,
}) => {
  await openWithAlerts(page);
  // Opening a draft, editing, copying, adding sets, navigating, reordering.
  await expect(rest(page)).toHaveCount(0);
  await card(page, 0).locator("input[inputmode]").first().fill("50");
  await page.keyboard.press("Enter");
  await copyLast(page, 0);
  await card(page, 0).getByRole("button", { name: "הוספת סט" }).click();
  await toggle(page, 1).click();
  await toggle(page, 0).click();
  await button(page, "סדר תרגילים").click();
  await button(page, "סיום סידור").click();
  await page.clock.runFor(1000);
  await expect(rest(page)).toHaveCount(0);

  // An empty set can be marked, but there is nothing to rest from.
  await check(page, 0, 2).click();
  await expect(check(page, 0, 2)).toHaveAttribute("aria-pressed", "true");
  await expect(rest(page)).toHaveCount(0);

  await check(page, 0, 0).click();
  await expect(rest(page)).toHaveText("0:30");
  // Un-marking another set leaves the rest alone; un-marking its own ends it,
  // also after a pause and a reopen.
  await check(page, 0, 2).click();
  await expect(rest(page)).toBeVisible();
  await settle(page);
  await button(page, "השהה מנוחה").click();
  await page.clock.runFor(1000);
  await page.reload();
  await resume(page);
  await expect(rest(page)).toBeVisible();
  await check(page, 0, 0).click();
  await expect(rest(page)).toHaveCount(0);
});

test("a tap landing on a control that just appeared does nothing", async ({ page }) => {
  await openWithAlerts(page);
  await page.goto("/workouts");
  await expect(button(page, "המשך אימון")).toBeVisible();
  const clicked = await page.evaluate(async () => {
    const find = (text: string) =>
      [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(text));
    find("המשך אימון")!.click();
    const get = (label: string) =>
      document.querySelector<HTMLElement>(`[aria-label="${label}"]`);
    while (!get("הגדרות אימון")) await new Promise(requestAnimationFrame);
    get("הגדרות אימון")!.click();
    get("סימון סט כבוצע")!.click();
    return true;
  });
  expect(clicked).toBe(true);
  await page.waitForTimeout(450);
  await expect(rest(page)).toHaveCount(0);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(check(page, 0, 0)).toHaveAttribute("aria-pressed", "false");
  // The same button works once it has been on screen.
  await copyLast(page, 0);
  await check(page, 0, 0).click();
  await expect(rest(page)).toBeVisible();
});

test("the end of a rest alerts exactly once", async ({ page }) => {
  await openWithAlerts(page);
  await copyLast(page, 0);
  await check(page, 0, 0).click();
  await page.clock.runFor("00:28");
  expect(await alerts(page)).toEqual([0, 0]);
  await page.clock.runFor("00:04");
  await expect.poll(() => alerts(page)).toEqual([1, 1]);

  // Re-renders, visibility changes and preference edits don't repeat it.
  await card(page, 0).locator("input[inputmode]").nth(2).fill("20");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.clock.runFor("00:10");
  expect(await alerts(page)).toEqual([1, 1]);

  // The next rest gets its own alert; a skipped one gets none.
  await check(page, 0, 1).click();
  await page.clock.runFor("00:32");
  await expect.poll(() => alerts(page)).toEqual([2, 2]);
  await card(page, 1).locator("input[inputmode]").nth(1).fill("8");
  await check(page, 1, 0).click();
  await settle(page);
  await button(page, "דלג על מנוחה").click();
  await page.clock.runFor("00:40");
  expect(await alerts(page)).toEqual([2, 2]);
});

test("a restored rest alerts once; one that ended long ago stays quiet", async ({ page }) => {
  await openWithAlerts(page);
  await copyLast(page, 0);
  await check(page, 0, 0).click();
  await page.clock.runFor(1000);
  await page.reload();
  await resume(page);
  await expect(rest(page)).toHaveText(/^0:2\d$/);
  await page.clock.runFor("00:32");
  await expect.poll(() => alerts(page)).toEqual([1, 1]);

  await copyLast(page, 1);
  await check(page, 0, 1).click();
  await expect(rest(page)).toBeVisible();
  await page.clock.fastForward("05:00");
  await expect(rest(page)).toHaveCount(0);
  expect(await alerts(page)).toEqual([1, 1]);
});

test("sound and vibration can be turned off separately", async ({ page }) => {
  await openWithAlerts(page);
  await button(page, "הגדרות אימון").click();
  await page.getByRole("checkbox", { name: "צליל בסיום" }).uncheck();
  await copyLast(page, 0);
  await check(page, 0, 0).click();
  await page.clock.runFor("00:32");
  await expect.poll(() => alerts(page)).toEqual([0, 1]);
  await settle(page);
  await button(page, "הגדרות אימון").click();
  await expect(restBar(page)).toHaveCount(0);
  await page.getByRole("checkbox", { name: "צליל בסיום" }).check();
  await page.getByRole("checkbox", { name: "רטט בסיום" }).uncheck();
  expect((await read(page, "yfos:settings")).restTimer).toEqual({
    seconds: 30,
    sound: true,
    vibrate: false,
  });
  await copyLast(page, 1);
  await check(page, 0, 1).click();
  await page.clock.runFor("00:32");
  await expect.poll(() => alerts(page)).toEqual([1, 1]);
});

/* ------------------------- Recovery and completion ------------------------ */

test("an edit made just before leaving isn't lost", async ({ page }) => {
  await open(page);
  // Within the autosave delay: only the exit flush can save this.
  await page.clock.pauseAt(new Date(NOW.getTime() + 60_000));
  await card(page, 0).locator("input[inputmode]").first().fill("77");
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  expect((await read(page, DRAFT_KEY)).entries[0].sets[0].weightKg).toBe(77);
});

test("finishing asks only when sets are left, and saves once with its links", async ({
  page,
}) => {
  await open(page, {
    "yfos:weekly-plan:v1": {
      version: 1,
      days: { 3: { type: "workout", templateId: "tpl-1", title: "אימון מלא" } },
    },
  });
  await check(page, 0, 0).click();
  await button(page, "סיים ושמור אימון").click();
  const dialog = page.getByRole("dialog", { name: "לסיים את האימון?" });
  await expect(dialog).toContainText("5 סטים");
  await dialog.getByRole("button", { name: "המשך להתאמן" }).click();
  expect((await read(page, "yfos:workouts")).length).toBe(1);

  await finishWorkout(page);
  await expect(page.getByTestId("workout-completion")).toBeVisible();
  await expect(page.getByText("1 מתוך 1 אימונים הושלמו השבוע")).toBeVisible();
  const saved = await read(page, "yfos:workouts");
  expect(saved.length).toBe(2);
  // The stored shape is unchanged: no timers leak into history.
  const { id, ...session } = saved[1];
  expect(id).toBeTruthy();
  expect(session).toEqual({
    date: "2026-12-23",
    title: "אימון מלא",
    muscleGroups: ["back", "chest", "legs"],
    templateId: "tpl-1",
    exercises: DRAFT.entries.map((e, i) =>
      i === 0 ? { ...e, sets: [set(1, 0, 0, true), set(2, 0, 0)] } : e,
    ),
  });
  await page.clock.runFor(2000);
  expect(await read(page, DRAFT_KEY)).toBeNull();
});

test("finishing with every set done needs no confirmation", async ({ page }) => {
  await open(page, { [DRAFT_KEY]: { ...DRAFT, entries: DRAFT.entries.slice(0, 1) } });
  await check(page, 0, 0).click();
  await check(page, 0, 1).click();
  await button(page, "סיים ושמור אימון").click();
  await expect(page.getByTestId("workout-completion")).toBeVisible();
});

/* --------------------------------- Layout --------------------------------- */

test("360px in both themes: the bar clears the navigation and the content", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page);
  for (const theme of ["light", "dark"]) {
    await page.evaluate((t) => {
      localStorage.setItem(
        "yfos:settings",
        JSON.stringify({ theme: t, restTimer: { seconds: 90 } }),
      );
    }, theme);
    await page.reload();
    await resume(page);
    const nav = page.getByRole("navigation", { name: "ניווט ראשי" });
    const box = async (l: ReturnType<typeof page.locator>) => (await l.boundingBox())!;
    const dockAboveNav = async () => {
      const d = await box(dock(page));
      expect(d.y + d.height).toBeLessThanOrEqual((await box(nav)).y);
    };
    await dockAboveNav();
    await page.screenshot({ path: `qa/screens/smart-idle-${theme}.png` });
    await button(page, "הגדרות אימון").click();
    await dockAboveNav();
    await page.screenshot({ path: `qa/screens/smart-config-${theme}.png` });
    await button(page, "הגדרות אימון").click();

    const done = await check(page, 0, 0).getAttribute("aria-pressed");
    if (done === "true") await check(page, 0, 0).click();
    await card(page, 0).getByRole("button", { name: /^העתק ביצוע קודם/ }).first().click();
    await check(page, 0, 0).click();
    await expect(rest(page)).toBeVisible();
    // The next set stays clear of the taller bar, and finishing is still possible.
    await page.clock.runFor(1000);
    const nextSet = await box(check(page, 0, 1));
    expect(nextSet.y + nextSet.height).toBeLessThanOrEqual((await box(dock(page))).y);
    await dockAboveNav();
    const bar = await box(restBar(page));
    const finish = await box(button(page, "סיים ושמור אימון"));
    expect(bar.y + bar.height).toBeLessThanOrEqual(finish.y);
    await page.screenshot({ path: `qa/screens/smart-rest-${theme}.png` });

    await button(page, "מזער הכל").click();
    await button(page, "פתח הכל").click();
    await page.evaluate(() =>
      window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }),
    );
    // At the end of the page the bar rests below the last control.
    const add = await box(button(page, "הוסף עוד תרגיל"));
    expect(add.y + add.height).toBeLessThanOrEqual((await box(dock(page))).y);
    await dockAboveNav();
    const top = await box(page.getByRole("button", { name: "גלילה למעלה" }));
    expect(top.y + top.height).toBeLessThanOrEqual((await box(dock(page))).y);
    await page.screenshot({ path: `qa/screens/smart-end-${theme}.png` });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
    // A running rest survives the reload, so end it before the next theme.
    await page.clock.runFor("01:31");
    await expect(restBar(page)).toContainText("המנוחה הסתיימה");
    await page.screenshot({ path: `qa/screens/smart-done-${theme}.png` });
    await page.clock.runFor(5000);
    await expect(restBar(page)).toHaveCount(0);
  }
});
