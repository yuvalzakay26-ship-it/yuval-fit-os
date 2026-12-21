import { test, expect, type Page } from "@playwright/test";
import { fromActiveWorkoutDraft } from "../lib/active-workout-draft";
import {
  formatClock,
  pauseRest,
  resetRest,
  restRemaining,
  restoreRest,
  resumeRest,
  startRest,
} from "../lib/rest-timer";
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
}

const read = (page: Page, key: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), key);
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
// Cards by position: 0 = lat-pulldown, 1 = bench-press, 2 = squat.
const card = (page: Page, i: number) => page.locator("section[data-done]").nth(i);
const toggle = (page: Page, i: number) => card(page, i).locator("button[aria-expanded]");
const check = (page: Page, i: number, setIndex: number) =>
  card(page, i).getByRole("button", { name: "סימון סט כבוצע" }).nth(setIndex);
const rest = (page: Page) => page.getByRole("timer", { name: "זמן מנוחה" });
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
  expect(restRemaining(resetRest(running, t0 + 80_000), t0 + 80_000)).toBe(90_000);
  expect(resetRest(paused, t0)).toEqual({ seconds: 90, pausedMs: 90_000 });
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

/* --------------------------------- Header -------------------------------- */

test("header: rename, set count, elapsed time and autosave survive a reopen", async ({
  page,
}) => {
  await open(page);
  await expect(elapsed(page)).toHaveText("0:00");
  await page.clock.runFor("02:05");
  await expect(elapsed(page)).toHaveText("2:05");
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
  const inputs = card(page, 0).getByRole("spinbutton");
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
  // Never done before: no column at all.
  await toggle(page, 2).click();
  await expect(card(page, 2).getByText("העתק")).toHaveCount(0);

  await card(page, 2).getByRole("button", { name: "הוספת סט" }).click();
  await expect(card(page, 2).getByRole("spinbutton")).toHaveCount(6);
  await card(page, 2).getByRole("button", { name: "הסרת סט" }).first().click();
  await expect(card(page, 2).getByRole("spinbutton")).toHaveCount(4);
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
  await card(page, 0).getByRole("spinbutton").first().fill("50");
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

test("rest: configure, auto-start, pause, resume, reset and skip", async ({ page }) => {
  await open(page);
  await check(page, 0, 0).click();
  await expect(rest(page)).toHaveCount(0); // Off by default.

  await button(page, "הגדרות מנוחה").click();
  await button(page, "הוסף 15 שניות").click();
  await page.getByRole("checkbox", { name: "התחל אוטומטית אחרי כל סט" }).check();
  expect((await read(page, "yfos:settings")).restTimer).toEqual({ seconds: 105, autoStart: true });

  await check(page, 0, 1).click();
  await expect(rest(page)).toHaveText("1:45");
  await page.clock.runFor("00:15");
  await expect(rest(page)).toHaveText("1:30");
  await button(page, "השהה מנוחה").click();
  await page.clock.runFor("05:00");
  await expect(rest(page)).toHaveText("1:30");
  await button(page, "המשך מנוחה").click();
  await page.clock.runFor("00:30");
  await expect(rest(page)).toHaveText("1:00");
  await button(page, "אפס מנוחה").click();
  await expect(rest(page)).toHaveText("1:45");
  await button(page, "דלג על מנוחה").click();
  await expect(rest(page)).toHaveCount(0);

  // Un-marking a set doesn't start a rest.
  await toggle(page, 0).click();
  await check(page, 0, 0).click();
  await expect(rest(page)).toHaveCount(0);
});

test("rest: right after backgrounding and reopening, gone once it is over", async ({
  page,
}) => {
  await open(page);
  await button(page, "מנוחה 1:30").click();
  await page.clock.runFor(1000);
  // Timers don't fire in the background: the clock jumps, then the app returns.
  await page.clock.fastForward("00:29");
  await expect(rest(page)).toHaveText("1:00");

  await page.reload();
  await page.clock.fastForward("00:20");
  await resume(page);
  await expect(rest(page)).toHaveText(/^0:(40|39)$/);
  await page.clock.fastForward("00:45");
  await expect(rest(page)).toHaveText("0:00");
  await expect(page.getByText("המנוחה הסתיימה")).toBeAttached();

  await page.reload();
  await resume(page);
  await expect(rest(page)).toHaveCount(0);
});

/* ------------------------- Recovery and completion ------------------------ */

test("an edit made just before leaving isn't lost", async ({ page }) => {
  await open(page);
  // Within the autosave delay: only the exit flush can save this.
  await page.clock.pauseAt(new Date(NOW.getTime() + 60_000));
  await card(page, 0).getByRole("spinbutton").first().fill("77");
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
        JSON.stringify({ theme: t, restTimer: { seconds: 90, autoStart: true } }),
      );
    }, theme);
    await page.reload();
    await resume(page);
    const dock = page.locator("[data-workout-dock]");
    const nav = page.getByRole("navigation", { name: "ניווט ראשי" });
    const box = async (l: ReturnType<typeof page.locator>) => (await l.boundingBox())!;
    const dockAboveNav = async () => {
      const d = await box(dock);
      expect(d.y + d.height).toBeLessThanOrEqual((await box(nav)).y);
    };
    await dockAboveNav();
    await page.screenshot({ path: `qa/screens/smart-idle-${theme}.png` });
    await button(page, "הגדרות מנוחה").click();
    await dockAboveNav();
    await page.screenshot({ path: `qa/screens/smart-config-${theme}.png` });
    await button(page, "הגדרות מנוחה").click();

    const done = await check(page, 0, 0).getAttribute("aria-pressed");
    if (done === "true") await check(page, 0, 0).click();
    await card(page, 0).getByRole("button", { name: /^העתק ביצוע קודם/ }).first().click();
    await check(page, 0, 0).click();
    await expect(rest(page)).toBeVisible();
    await page.screenshot({ path: `qa/screens/smart-rest-${theme}.png` });

    await button(page, "מזער הכל").click();
    await button(page, "פתח הכל").click();
    await page.evaluate(() =>
      window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }),
    );
    // At the end of the page the bar rests below the last control.
    const add = await box(button(page, "הוסף עוד תרגיל"));
    expect(add.y + add.height).toBeLessThanOrEqual((await box(dock)).y);
    await dockAboveNav();
    const top = await box(page.getByRole("button", { name: "גלילה למעלה" }));
    expect(top.y + top.height).toBeLessThanOrEqual((await box(dock)).y);
    await page.screenshot({ path: `qa/screens/smart-end-${theme}.png` });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
    // A running rest survives the reload, so end it before the next theme.
    await button(page, "דלג על מנוחה").click();
    await page.clock.runFor(1000);
  }
});
