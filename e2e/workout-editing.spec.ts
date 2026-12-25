import { test, expect, type Page } from "@playwright/test";
import { finishWorkout, seedWelcomeSeen, todayISO } from "./fixtures";

// Saved workouts: the full view, editing in place, duration, and getting back to an
// unfinished workout from every tab (docs/WORKOUT_HUB.md).

const WORKOUTS = "yfos:workouts";
const DRAFT_KEY = "yfos:active-workout-draft:v1";

const set = (setNumber: number, weightKg: number, reps: number, completed?: boolean) => ({
  setNumber,
  weightKg,
  reps,
  ...(completed === undefined ? {} : { completed }),
});

// Oldest first, as stored. "Push" and "Pull" share a date, so their order matters.
const LEGACY = {
  id: "w-legacy",
  date: "2026-06-01",
  title: "אימון ישן",
  muscleGroups: ["chest", "cardio"],
  exercises: [
    { exerciseId: "retired-exercise", sets: [set(1, 30, 10)] },
    { exerciseId: "bench-press", sets: [set(1, 100, 5), set(2, 100, 4)] },
  ],
};
const PUSH = {
  id: "w-push",
  date: "2026-06-15",
  title: "Push",
  muscleGroups: ["chest"],
  templateId: "tpl-1",
  durationMs: 65 * 60_000,
  futureField: { keep: true },
  exercises: [
    {
      exerciseId: "bench-press",
      sets: [{ ...set(1, 60, 10, true), note: "קל" }, set(2, 70, 8, false)],
    },
  ],
};
const PULL = {
  id: "w-pull",
  date: "2026-06-15",
  title: "Pull",
  muscleGroups: ["back"],
  exercises: [{ exerciseId: "lat-pulldown", sets: [set(1, 40, 10, true)] }],
};
const HISTORY = [LEGACY, PUSH, PULL];
const DRAFT = {
  version: 1,
  updatedAt: "2026-06-16T08:00:00.000Z",
  title: "אימון פתוח",
  entries: [{ exerciseId: "squat", sets: [set(1, 80, 5, true)] }],
};

async function seed(page: Page, extra: Record<string, unknown> = {}) {
  await seedWelcomeSeen(page);
  await page.addInitScript(
    (entries) => {
      if (sessionStorage.getItem("edit-seeded")) return;
      sessionStorage.setItem("edit-seeded", "1");
      for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, JSON.stringify(v));
    },
    { [WORKOUTS]: HISTORY, ...extra },
  );
}
const read = (page: Page, key: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), key);
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const save = (page: Page) => button(page, "שמירת שינויים");
const detail = (page: Page) => page.getByTestId("workout-detail");
const exercise = (page: Page, name: string) => page.getByRole("region", { name });
const BENCH = /לחיצת חזה/;

async function openEditor(page: Page, id: string) {
  await page.goto(`/workouts?tab=history&workout=${id}`);
  await button(page, "עריכה").click();
}

test("the full view shows every set, and Back returns to the list", async ({ page }) => {
  await seed(page);
  await page.goto("/workouts?tab=history");
  await button(page, /^Push/).click();
  await button(page, "פרטים ועריכה").click();
  await expect(detail(page)).toContainText("Push");
  await expect(detail(page)).toContainText("1ש 5ד");
  await expect(page.getByText('60 ק"ג × 10')).toBeVisible();
  await expect(page.getByText('70 ק"ג × 8')).toBeVisible();
  await expect(page.getByText("לא סומן כבוצע")).toHaveCount(1);

  await page.goBack();
  await expect(page.getByRole("tab", { name: "היסטוריה" })).toBeVisible();
  await button(page, /^Push/).click();
  await button(page, "פרטים ועריכה").click();
  await button(page, "חזרה להיסטוריה").click();
  await expect(page).toHaveURL(/\?tab=history$/);
  await expect(button(page, /^Push/)).toBeVisible();

  // A record that no longer exists falls back to the list.
  await page.goto("/workouts?tab=history&workout=gone");
  await expect(button(page, /^Pull/)).toBeVisible();
});

test("saving updates the original record only, in place", async ({ page }) => {
  await seed(page);
  await openEditor(page, "w-push");
  await page.getByLabel("שם האימון").fill("  Push חדש ");
  await page.getByLabel('משקל (ק"ג), סט 1').fill("62.5");
  await page.getByLabel("חזרות, סט 1").fill("12");
  await button(page, "סימון סט כבוצע").nth(1).click();
  await button(page, "הוספת סט").click();
  await page.getByLabel("חזרות, סט 3").fill("6");
  expect(await read(page, WORKOUTS)).toEqual(HISTORY);

  await save(page).click();
  await expect(page.getByText("השינויים נשמרו")).toBeVisible();
  await expect(detail(page)).toContainText("Push חדש");
  const expected = {
    ...PUSH,
    title: "Push חדש",
    exercises: [
      {
        exerciseId: "bench-press",
        sets: [
          { ...set(1, 62.5, 12, true), note: "קל" },
          set(2, 70, 8, true),
          set(3, 0, 6, false),
        ],
      },
    ],
  };
  expect(await read(page, WORKOUTS)).toEqual([LEGACY, expected, PULL]);

  // Saving again, and after a reload, still never adds a record.
  await button(page, "עריכה").click();
  await save(page).click();
  await page.reload();
  await expect(detail(page)).toContainText("Push חדש");
  expect(await read(page, WORKOUTS)).toEqual([LEGACY, expected, PULL]);
});

test("cancel keeps the record, asking first when something changed", async ({ page }) => {
  await seed(page);
  await openEditor(page, "w-push");
  await button(page, "ביטול").click();
  await expect(detail(page)).toBeVisible();

  await button(page, "עריכה").click();
  await page.getByLabel("חזרות, סט 1").fill("99");
  await button(page, "ביטול").click();
  const dialog = page.getByRole("dialog", { name: "לבטל את השינויים?" });
  await dialog.getByRole("button", { name: "המשך לערוך" }).click();
  await expect(page.getByLabel("חזרות, סט 1")).toHaveValue("99");
  await button(page, "ביטול").click();
  await dialog.getByRole("button", { name: "בטל שינויים" }).click();
  await expect(page.getByText('60 ק"ג × 10')).toBeVisible();
  expect(await read(page, WORKOUTS)).toEqual(HISTORY);
});

test("invalid edits can't be saved, and a refused write keeps them", async ({ page }) => {
  await seed(page);
  await openEditor(page, "w-pull");
  const date = page.getByLabel("תאריך");
  for (const bad of ["2999-01-01", ""]) {
    await date.fill(bad);
    await expect(save(page)).toBeDisabled();
  }
  await date.fill("2026-06-14");
  await button(page, /^אפשרויות לתרגיל/).click();
  await page.getByRole("menuitem", { name: "הסרת תרגיל" }).click();
  await expect(page.getByText("צריך לפחות תרגיל אחד כדי לשמור.")).toBeVisible();
  await expect(save(page)).toBeDisabled();
  await button(page, "הוספת תרגיל").click();
  const picker = page.getByRole("dialog", { name: "בחירת תרגיל" });
  await picker.getByRole("textbox").fill("squat");
  await picker.getByRole("button", { name: /סקוואט/ }).first().click();
  await page.keyboard.press("Escape");

  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k: string, v: string) {
      if (k === "yfos:workouts") throw new DOMException("full", "QuotaExceededError");
      original.call(this, k, v);
    };
  });
  await save(page).click();
  await expect(page.getByText(/השמירה נכשלה/)).toBeVisible();
  await expect(date).toHaveValue("2026-06-14");
  expect(await read(page, WORKOUTS)).toEqual(HISTORY);
});

test("legacy records: unknown exercises, marks and duration stay as they were", async ({
  page,
}) => {
  await seed(page);
  await page.goto("/workouts?tab=history");
  await expect(page.getByText("אין סטים שסומנו כבוצעו")).toHaveCount(1);
  await page.goto("/workouts?tab=history&workout=w-legacy");
  await expect(detail(page)).toContainText("לא תועד");
  await expect(detail(page)).toContainText("אין סטים שסומנו כבוצעו");
  await expect(page.getByRole("heading", { name: "retired-exercise" })).toBeVisible();

  await button(page, "עריכה").click();
  await exercise(page, "retired-exercise").getByLabel("חזרות, סט 1").fill("11");
  // Removing the bench press drops its muscle group, but not the unexplained one.
  await button(page, /^אפשרויות לתרגיל/).nth(1).click();
  await page.getByRole("menuitem", { name: "הסרת תרגיל" }).click();
  await save(page).click();
  await expect(detail(page)).toBeVisible();
  expect((await read(page, WORKOUTS))[0]).toEqual({
    ...LEGACY,
    muscleGroups: ["cardio"],
    exercises: [{ exerciseId: "retired-exercise", sets: [set(1, 30, 11)] }],
  });
});

test("statistics and records follow an edit without a reload", async ({ page }) => {
  await seed(page);
  await openEditor(page, "w-push");
  await button(page, "סימון סט כבוצע").nth(1).click();
  await page.getByLabel('משקל (ק"ג), סט 2').fill("120");
  await page.getByLabel("תאריך").fill(todayISO());
  await save(page).click();
  await expect(detail(page)).toContainText('1,560 ק"ג');
  // In-app navigation: the same page keeps running.
  await page.evaluate(() => ((window as unknown as { alive: boolean }).alive = true));
  await page.getByRole("navigation", { name: "ניווט ראשי" }).locator('a[href="/progress"]').click();
  const summary = page.getByTestId("last-workout-summary");
  await expect(summary).toContainText("Push");
  await expect(summary).toContainText("1,560");
  // The total over all time, which includes the older 400 kg workout.
  await button(page, "הכל").click();
  await expect(page.locator("[data-metric=volumeKg]")).toContainText("1,960");
  await expect(page.getByText(/^120\s*ק"ג$/)).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { alive: boolean }).alive)).toBe(true);
});

test("a scheduled workout still completes its day after an edit", async ({ page }) => {
  const today = todayISO();
  const template = {
    id: "tpl-1",
    title: "תבנית",
    muscleGroups: ["chest"],
    exerciseIds: ["bench-press"],
    createdAt: "2026-06-01T08:00:00.000Z",
  };
  const day = { type: "workout", templateId: "tpl-1", title: "תבנית" };
  await seed(page, {
    [WORKOUTS]: [{ ...PUSH, date: today }],
    "yfos:workout-templates:v1": [template],
    "yfos:weekly-plan:v1": {
      version: 1,
      days: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, day])),
    },
  });
  await openEditor(page, "w-push");
  await page.getByLabel("שם האימון").fill("שם אחר");
  await save(page).click();
  await button(page, "חזרה להיסטוריה").click();
  await page.getByRole("tab", { name: "השבוע שלי" }).click();
  await expect(page.getByText("1 מתוך 7 אימונים הושלמו השבוע")).toBeVisible();
  expect((await read(page, WORKOUTS))[0].templateId).toBe("tpl-1");
});

test("a new workout stores its duration; an old draft's is unknown", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-23T10:00:00") });
  await seed(page);
  await page.goto("/workouts?new=1");
  await button(page, "בחר תרגיל ראשון").click();
  const picker = page.getByRole("dialog", { name: "בחירת תרגיל" });
  await picker.getByRole("textbox").fill("squat");
  await picker.getByRole("button", { name: /סקוואט/ }).first().click();
  await page.keyboard.press("Escape");
  await page.clock.runFor(1000);
  // Closing the app counts, as in the header's clock.
  await page.clock.fastForward("40:00");
  await page.goto("/workouts");
  await button(page, "המשך אימון").click();
  await finishWorkout(page);
  await expect(page.getByTestId("workout-completion")).toBeVisible();
  const saved = (await read(page, WORKOUTS)).at(-1);
  expect(Math.floor(saved.durationMs / 60_000)).toBe(40);

  // No start time, also after the draft was written again by this version.
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [DRAFT_KEY, JSON.stringify(DRAFT)]);
  await page.goto("/workouts");
  await button(page, "המשך אימון").click();
  await page.clock.runFor(1000);
  await page.reload();
  await button(page, "המשך אימון").click();
  await finishWorkout(page);
  await expect(page.getByTestId("workout-completion")).toBeVisible();
  const all = await read(page, WORKOUTS);
  expect(all).toHaveLength(HISTORY.length + 2);
  expect(all.at(-1)).not.toHaveProperty("durationMs");
});

test("a workout across midnight gets its start date, which can still be edited", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-26T23:30:00") });
  await seed(page);
  const start = async () => {
    await page.goto("/workouts?new=1");
    await button(page, "בחר תרגיל ראשון").click();
    const picker = page.getByRole("dialog", { name: "בחירת תרגיל" });
    await picker.getByRole("textbox").fill("squat");
    await picker.getByRole("button", { name: /סקוואט/ }).first().click();
    await page.keyboard.press("Escape");
    await page.clock.runFor(1000);
  };
  await start();
  await page.clock.fastForward("01:00:00");
  await finishWorkout(page);
  await expect(page.getByTestId("workout-completion")).toBeVisible();
  const saved = (await read(page, WORKOUTS)).at(-1);
  expect(saved.date).toBe("2026-12-26");
  expect(Math.floor(saved.durationMs / 60_000)).toBe(60);

  await openEditor(page, saved.id);
  await page.locator("input[type=date]").fill("2026-12-24");
  await save(page).click();
  await expect.poll(async () => (await read(page, WORKOUTS)).at(-1).date).toBe("2026-12-24");

  // Opened in the evening, left untouched on screen, and only done the next day.
  await start();
  await page.clock.fastForward("10:00:00");
  await button(page, "סימון סט כבוצע").click();
  await expect(page.getByText("1/1 סטים", { exact: true })).toBeVisible();
  await page.clock.runFor(1000);
  await finishWorkout(page);
  await expect(page.getByTestId("workout-completion")).toBeVisible();
  expect((await read(page, WORKOUTS)).at(-1).date).toBe("2026-12-27");
});

test("an unfinished workout can be resumed from every tab, and survives an edit", async ({
  page,
}) => {
  await seed(page, { [DRAFT_KEY]: DRAFT });
  await openEditor(page, "w-pull");
  await page.getByLabel("חזרות, סט 1").fill("11");
  await save(page).click();
  await expect(detail(page)).toBeVisible();
  expect(await read(page, DRAFT_KEY)).toEqual(DRAFT);

  for (const tab of ["week", "templates", "history"]) {
    await page.goto(`/workouts?tab=${tab}`);
    await expect(page.getByRole("heading", { name: "אימון פתוח" })).toHaveCount(1);
    await expect(button(page, "מחק טיוטה")).toHaveCount(1);
    await button(page, "המשך אימון").click();
    await expect(page.locator("#workout-title")).toHaveValue("אימון פתוח");
  }
});

test("edits and durations round-trip through a backup; older backups still restore", async ({
  page,
}) => {
  await seed(page);
  await openEditor(page, "w-push");
  await page.getByLabel("חזרות, סט 1").fill("11");
  await save(page).click();
  await expect(detail(page)).toBeVisible();
  const edited = await read(page, WORKOUTS);

  await page.goto("/backup");
  const download = page.waitForEvent("download");
  await button(page, "ייצא גיבוי").click();
  const chunks: Buffer[] = [];
  for await (const chunk of await (await download).createReadStream()) {
    chunks.push(chunk as Buffer);
  }
  const backup = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  expect(backup.backupVersion).toBe(1);
  expect(backup.data.workouts).toEqual(edited);

  const older = { ...backup, data: { workouts: [LEGACY] } };
  for (const [file, expected] of [
    [older, [LEGACY]],
    [backup, edited],
  ]) {
    await page.goto("/backup");
    await page.locator('input[type="file"]').setInputFiles({
      name: "backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(file)),
    });
    await button(page, "שחזר עכשיו").click();
    await page.getByRole("dialog").getByRole("button", { name: /שחזר/ }).click();
    await button(page, "רענן עכשיו").click();
    await expect(page.getByText("הגיבוי שוחזר בהצלחה")).toHaveCount(0);
    expect(await read(page, WORKOUTS)).toEqual(expected);
  }
  await page.goto("/workouts?tab=history&workout=w-push");
  await expect(detail(page)).toContainText("1ש 5ד");
});

test("view, editor and resume bar fit 360px in both themes", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await seed(page, { [DRAFT_KEY]: DRAFT });
  const check = async (name: string) => {
    await page.screenshot({ path: `qa/screens/${name}.png`, animations: "disabled" });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
  };
  for (const theme of ["light", "dark"]) {
    await page.addInitScript((t) => {
      localStorage.setItem("yfos:settings", JSON.stringify({ theme: t }));
    }, theme);
    await page.goto("/workouts?tab=history");
    await button(page, /^אימון ישן/).click();
    await check(`edit-list-${theme}`);
    await button(page, "פרטים ועריכה").click();
    await expect(detail(page)).toBeVisible();
    await check(`edit-legacy-${theme}`);
    await openEditor(page, "w-push");
    await expect(page.getByRole("heading", { name: BENCH })).toBeVisible();
    await check(`edit-editor-${theme}`);
    const bar = (await page.locator("[data-workout-dock]").boundingBox())!;
    const nav = (await page.getByRole("navigation", { name: "ניווט ראשי" }).boundingBox())!;
    expect(bar.y + bar.height).toBeLessThanOrEqual(nav.y);
  }
});

/* ---------------------------- Unsaved edits ---------------------------- */

const leaveDialog = (page: Page) => page.getByRole("dialog", { name: "לצאת בלי לשמור?" });
const reps = (page: Page) => page.getByLabel("חזרות, סט 1");

/** List → full view → editor with one change, all in-app. */
async function editFromList(page: Page) {
  await seed(page);
  await page.goto("/workouts?tab=history");
  await button(page, /^Pull/).click();
  await button(page, "פרטים ועריכה").click();
  await button(page, "עריכה").click();
  await reps(page).fill("99");
}

test("browser Back asks before losing edits, every time", async ({ page }) => {
  await editFromList(page);
  for (let i = 0; i < 2; i++) {
    await page.goBack();
    await leaveDialog(page).getByRole("button", { name: "המשך לערוך" }).click();
    await expect(leaveDialog(page)).toHaveCount(0);
    await expect(reps(page)).toHaveValue("99");
  }
  // Pressing Back again while being asked doesn't slip through.
  await page.goBack();
  await expect(leaveDialog(page)).toBeVisible();
  await page.goBack();
  await expect(leaveDialog(page)).toBeVisible();
  await leaveDialog(page).getByRole("button", { name: "צא בלי לשמור" }).click();
  await expect(page).toHaveURL(/\?tab=history$/);
  await expect(button(page, /^Pull/)).toBeVisible();
  expect(await read(page, WORKOUTS)).toEqual(HISTORY);
});

test("Back isn't blocked without edits, or once they are undone", async ({ page }) => {
  await editFromList(page);
  await reps(page).fill("10");
  await page.goBack();
  await expect(page).toHaveURL(/\?tab=history$/);
  await expect(button(page, /^Pull/)).toBeVisible();
  await expect(leaveDialog(page)).toHaveCount(0);
});

test("saving or cancelling leaves no extra step in the history", async ({ page }) => {
  await editFromList(page);
  await save(page).click();
  await expect(page.getByText("השינויים נשמרו")).toBeVisible();
  await button(page, "עריכה").click();
  await reps(page).fill("5");
  await button(page, "ביטול").click();
  await page.getByRole("dialog").getByRole("button", { name: "בטל שינויים" }).click();
  await expect(detail(page)).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\?tab=history$/);
  await expect(button(page, /^Pull/)).toBeVisible();
  expect((await read(page, WORKOUTS))[2].exercises[0].sets[0].reps).toBe(99);
});

test("in-app links ask before losing edits", async ({ page }) => {
  await editFromList(page);
  const link = page
    .getByRole("navigation", { name: "ניווט ראשי" })
    .locator('a[href="/progress"]');
  await link.click();
  await leaveDialog(page).getByRole("button", { name: "המשך לערוך" }).click();
  await expect(reps(page)).toHaveValue("99");
  await link.click();
  await leaveDialog(page).getByRole("button", { name: "צא בלי לשמור" }).click();
  await expect(page).toHaveURL(/\/progress$/);
  expect(await read(page, WORKOUTS)).toEqual(HISTORY);
  // Back returns to the workout, not to a duplicate of it.
  await page.goBack();
  await expect(detail(page)).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\?tab=history$/);
});

test("reloading asks only while there are unsaved edits", async ({ page }) => {
  await editFromList(page);
  const asked: string[] = [];
  page.on("dialog", (d) => {
    asked.push(d.type());
    void d.accept();
  });
  await reps(page).fill("10");
  await page.reload();
  expect(asked).toEqual([]);
  await button(page, "עריכה").click();
  await reps(page).fill("99");
  await page.reload();
  expect(asked).toEqual(["beforeunload"]);
});
