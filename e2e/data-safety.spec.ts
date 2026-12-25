import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { malformedModule } from "../lib/backup-validation";
import { finishWorkout, seedWelcomeSeen, todayISO } from "./fixtures";

// Data integrity: refused writes, unreadable data, the day changing while the app is
// open, unfinished workouts, deletion, restore and reset. See docs/DATA_SAFETY.md.

const WORKOUTS = "yfos:workouts";
const DRAFT_KEY = "yfos:active-workout-draft:v1";
const LOGS = "yfos:foodLogs";
const WATER = "yfos:water-logs:v1";
const SUPPS = "yfos:supplements:v1";
const SUPP_LOGS = "yfos:supplement-logs:v1";
const SETTINGS = "yfos:settings";

const set = (n: number, weightKg: number, reps: number) => ({
  setNumber: n,
  weightKg,
  reps,
  completed: true,
});
const workout = (id: string, date: string) => ({
  id,
  date,
  title: `אימון ${id}`,
  muscleGroups: ["chest"],
  exercises: [{ exerciseId: "bench-press", sets: [set(1, 80, 5)] }],
});
const DRAFT = {
  version: 1,
  updatedAt: new Date().toISOString(),
  title: "אימון פתוח",
  entries: [{ exerciseId: "squat", sets: [set(1, 60, 5)] }],
};
const CREATINE = {
  id: "s1",
  name: "קריאטין",
  category: "performance",
  isActive: true,
  createdAt: "2026-01-01T00:00:00.000Z",
};

/** Store values before the app first runs, without repeating it on a reload. */
async function open(page: Page, path: string, entries: Record<string, unknown> = {}) {
  await seedWelcomeSeen(page);
  await page.goto("/privacy");
  await page.evaluate((all) => {
    for (const [k, v] of Object.entries(all)) {
      localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
    }
  }, entries);
  await page.goto(path);
}
const raw = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);
const read = async (page: Page, key: string) => JSON.parse((await raw(page, key)) ?? "null");
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", typeof name === "string" ? { name, exact: true } : { name });
const notice = (page: Page) => page.getByRole("alert").filter({ hasText: "השינוי לא נשמר" });

/** Refuse writes, as a full device does, to the given keys or to every key. */
const fill = (page: Page, keys?: string[]) =>
  page.evaluate((only) => {
    const w = window as unknown as { free?: () => void };
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k: string, v: string) {
      if (this === localStorage && (!only || only.includes(k))) {
        throw new DOMException("full", "QuotaExceededError");
      }
      original.call(this, k, v);
    };
    w.free = () => {
      Storage.prototype.setItem = original;
    };
  }, keys);
const free = (page: Page) =>
  page.evaluate(() => (window as unknown as { free: () => void }).free());

/* ---------------------------- Refused writes ---------------------------- */

test("a workout that can't be saved stays open, and retrying saves it once", async ({ page }) => {
  await open(page, "/workouts?start=tpl-legs", { [WORKOUTS]: [workout("old", "2026-01-05")] });
  await page.getByLabel('משקל (ק"ג), סט 1').first().fill("100");
  await expect.poll(async () => JSON.stringify(await read(page, DRAFT_KEY))).toContain("100");

  await fill(page, [WORKOUTS]);
  await finishWorkout(page);
  const failed = page.getByRole("dialog", { name: "האימון לא נשמר" });
  await expect(failed).toBeVisible();
  await expect(page.getByTestId("workout-completion")).toHaveCount(0);
  await failed.getByRole("button", { name: "נסה שוב" }).click();
  await expect(failed).toBeVisible();
  expect(await read(page, WORKOUTS)).toHaveLength(1);
  expect(JSON.stringify(await read(page, DRAFT_KEY))).toContain("100");
  await failed.getByRole("button", { name: "חזרה לאימון" }).click();
  await expect(page.getByLabel('משקל (ק"ג), סט 1').first()).toHaveValue("100");

  await free(page);
  await finishWorkout(page);
  await expect(page.getByTestId("workout-completion")).toBeVisible();
  const saved = await read(page, WORKOUTS);
  expect(saved).toHaveLength(2);
  expect(saved[1].exercises[0].sets[0].weightKg).toBe(100);
  expect(await raw(page, DRAFT_KEY)).toBeNull();
});

test("a draft left behind by a saved workout can't add it twice", async ({ page }) => {
  await open(page, "/workouts?start=tpl-legs");
  await expect.poll(async () => (await read(page, DRAFT_KEY))?.sessionId).toBeTruthy();
  const draft = await raw(page, DRAFT_KEY);
  await finishWorkout(page);
  await expect(page.getByTestId("workout-completion")).toBeVisible();

  // As if the app was closed between saving the workout and clearing the draft.
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [DRAFT_KEY, draft!]);
  await page.goto("/workouts");
  await button(page, "המשך אימון").click();
  await finishWorkout(page);
  await expect(page.getByTestId("workout-completion")).toBeVisible();
  expect(await read(page, WORKOUTS)).toHaveLength(1);
});

test("leaving a workout whose draft can't be stored keeps it open", async ({ page }) => {
  await open(page, "/workouts?new=1");
  await fill(page);
  await page.locator("#workout-title").fill("חשוב");
  await expect(page.getByText("לא נשמר", { exact: true })).toBeVisible();
  await button(page, "יציאה").click();
  await button(page, "צא — הטיוטה נשמרה").click();
  const failed = page.getByRole("dialog", { name: "הטיוטה לא נשמרה" });
  await expect(failed).toBeVisible();
  await free(page);
  await failed.getByRole("button", { name: "נסה שוב" }).click();
  await expect(page.getByRole("tablist")).toBeVisible();
  expect((await read(page, DRAFT_KEY)).title).toBe("חשוב");
});

test("forms keep their input when saving fails", async ({ page }) => {
  await open(page, "/nutrition/add?foodId=oats");
  await page.getByLabel("כמות", { exact: true }).fill("135");
  await fill(page);
  await button(page, "שמירה ליומן").click();
  await expect(page.getByText("השמירה במכשיר נכשלה")).toBeVisible();
  await expect(page.getByLabel("כמות", { exact: true })).toHaveValue("135");
  expect(await raw(page, LOGS)).toBeNull();
  await free(page);
  await button(page, "שמירה ליומן").click();
  await expect(page).toHaveURL(/\/nutrition$/);
  expect(await read(page, LOGS)).toHaveLength(1);

  await page.goto("/nutrition/supplements/add");
  await page.getByLabel("שם התוסף").fill("מגנזיום");
  await fill(page);
  await button(page, "שמור תוסף").click();
  await expect(page.getByText("השמירה במכשיר נכשלה")).toBeVisible();
  await expect(page.getByLabel("שם התוסף")).toHaveValue("מגנזיום");
  await free(page);
  await button(page, "שמור תוסף").click();
  await expect(page).toHaveURL(/\/nutrition\/supplements$/);
  expect(await read(page, SUPPS)).toHaveLength(1);
});

test("single-tap changes say they failed, and retry applies each one once", async ({ page }) => {
  await open(page, "/", { [SUPPS]: [CREATINE] });
  await fill(page);
  await page.getByRole("button", { name: /כוס/ }).first().click();
  await page.locator("li", { hasText: "קריאטין" }).getByRole("button").click();
  await expect(notice(page)).toBeVisible();
  await expect(page.getByText("0 מתוך 1 סומנו")).toBeVisible();
  await button(page, "נסה שוב").click();
  await expect(notice(page)).toBeVisible();

  await free(page);
  await button(page, "נסה שוב").click();
  await expect(notice(page)).toHaveCount(0);
  await expect(page.getByText("1 מתוך 1 סומנו")).toBeVisible();
  expect((await read(page, WATER))[0].entries).toHaveLength(1);
  expect(await read(page, SUPP_LOGS)).toHaveLength(1);
});

test("settings that weren't stored stay on screen and are retried", async ({ page }) => {
  await open(page, "/settings", { [SETTINGS]: { theme: "light", waterGoalMl: 3000 } });
  await fill(page);
  await page.getByLabel("יעד קלוריות").fill("2750");
  await expect(notice(page)).toBeVisible();
  await expect(page.getByLabel("יעד קלוריות")).toHaveValue("2750");
  expect((await read(page, SETTINGS)).calorieGoal).toBeUndefined();
  await free(page);
  await button(page, "נסה שוב").click();
  await expect(notice(page)).toHaveCount(0);
  expect(await read(page, SETTINGS)).toMatchObject({ calorieGoal: 2750, waterGoalMl: 3000 });
});

/** Click something that downloads a file, and return the file. */
async function download(page: Page, click: () => Promise<void>) {
  const [file] = await Promise.all([page.waitForEvent("download"), click()]);
  return { name: file.suggestedFilename(), text: await readFile(await file.path(), "utf8") };
}
const unsavedNotice = (page: Page) =>
  page.getByRole("alert").filter({ hasText: "האימון הפתוח לא נשמר" });

test("a workout that can't be stored survives links and Back", async ({ page }) => {
  await open(page, "/");
  await page.locator('nav a[href="/workouts"]').click();
  await button(page, "אימון חופשי").first().click();
  await fill(page);
  const title = page.locator("#workout-title");
  await title.fill("בלי מקום");
  // Before the autosave has even tried.
  await page.locator('nav a[href="/nutrition"]').click();
  await expect(page).toHaveURL(/\/nutrition$/);
  await expect(unsavedNotice(page)).toBeVisible();
  expect(await raw(page, DRAFT_KEY)).toBeNull();

  await page.goBack();
  await button(page, "המשך אימון").click();
  await expect(title).toHaveValue("בלי מקום");
  await expect(page.getByTestId("draft-not-saved")).toBeVisible();
  await expect(unsavedNotice(page)).toHaveCount(0);

  // Starting another workout still finds it, and Back out of the builder keeps it.
  await title.fill("עדיין כאן");
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("עדיין כאן")).toBeVisible();
  await button(page, "נסה שוב").click();
  await expect(unsavedNotice(page)).toBeVisible();
  await free(page);
  await button(page, "נסה שוב").click();
  await expect(unsavedNotice(page)).toHaveCount(0);
  expect((await read(page, DRAFT_KEY)).title).toBe("עדיין כאן");
});

test("closing asks only while the workout isn't stored", async ({ page }) => {
  await open(page, "/workouts?new=1");
  const asks = () =>
    page.evaluate(() => {
      const e = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    });
  await page.locator("#workout-title").fill("א");
  await expect.poll(async () => (await read(page, DRAFT_KEY))?.title).toBe("א");
  expect(await asks()).toBe(false);
  await fill(page);
  await page.locator("#workout-title").fill("ב");
  const bar = page.getByTestId("draft-not-saved");
  await expect(bar).toBeVisible();
  expect(await asks()).toBe(true);
  await free(page);
  await bar.getByRole("button", { name: "נסה שוב" }).click();
  await expect(bar).toHaveCount(0);
  expect(await asks()).toBe(false);
  expect((await read(page, DRAFT_KEY)).title).toBe("ב");
});

test("an emergency export restores the workout and nothing else", async ({ page }) => {
  await open(page, "/workouts?start=tpl-legs", { [WORKOUTS]: [workout("old", "2026-01-05")] });
  await fill(page);
  await page.getByLabel('משקל (ק"ג), סט 1').first().fill("100");
  const bar = page.getByTestId("draft-not-saved");
  await expect(bar).toBeVisible();
  const fromBar = await download(page, () => bar.getByRole("button", { name: "ייצוא" }).click());
  expect(fromBar.name).toMatch(/^fit-os-workout-.*\.json$/);

  // The same from the failed save, and from another screen.
  await finishWorkout(page);
  const failed = page.getByRole("dialog", { name: "האימון לא נשמר" });
  const fromDialog = await download(page, () =>
    failed.getByRole("button", { name: "ייצוא האימון לקובץ" }).click(),
  );
  await failed.getByRole("button", { name: "חזרה לאימון" }).click();
  await page.locator('nav a[href="/nutrition"]').click();
  const fromNotice = await download(page, () =>
    unsavedNotice(page).getByRole("button", { name: "ייצוא" }).click(),
  );
  for (const { text } of [fromBar, fromDialog, fromNotice]) {
    const { data } = JSON.parse(text);
    expect(Object.keys(data)).toEqual(["activeWorkoutDraft"]);
    expect(data.activeWorkoutDraft.entries[0].sets[0].weightKg).toBe(100);
  }

  // On a device with room, as if the app had been closed.
  await free(page);
  await page.evaluate((k) => localStorage.removeItem(k), DRAFT_KEY);
  page.on("dialog", (d) => d.accept());
  await page.goto("/privacy");
  await page.evaluate((k) => localStorage.removeItem(k), DRAFT_KEY);
  await loadBackup(page, JSON.parse(fromNotice.text).data);
  await button(page, "שחזר עכשיו").click();
  await page.getByRole("dialog").getByRole("button", { name: "שחזר עכשיו" }).click();
  await expect.poll(() => raw(page, DRAFT_KEY)).not.toBeNull();
  expect(await read(page, WORKOUTS)).toEqual([workout("old", "2026-01-05")]);
  await page.goto("/workouts");
  await button(page, "המשך אימון").click();
  await expect(page.getByLabel('משקל (ק"ג), סט 1').first()).toHaveValue("100");
  await finishWorkout(page);
  await expect(page.getByTestId("workout-completion")).toBeVisible();
  expect(await read(page, WORKOUTS)).toHaveLength(2);
});

test("a full backup includes a workout that isn't stored", async ({ page }) => {
  await open(page, "/workouts?new=1");
  await fill(page, [DRAFT_KEY]);
  await page.locator("#workout-title").fill("רק בזיכרון");
  await page.locator('nav a[href="/more"]').click();
  await page.locator('a[href="/backup"]').first().click();
  const { text } = await download(page, () => button(page, "ייצא גיבוי").click());
  expect(JSON.parse(text).data.activeWorkoutDraft.title).toBe("רק בזיכרון");
});

test("unreadable data can be downloaded as it is, and is never restored", async ({ page }) => {
  const live = '[{"id":"a","date":"2026-01-01"';
  const copy = '{"half":"נתון';
  await open(page, "/backup", {
    [WORKOUTS]: live,
    [`yfos:unreadable:${LOGS}:2026-12-01T10:00:00.000Z`]: copy,
  });
  const before = await page.evaluate(() => JSON.stringify(localStorage));
  const section = page.getByTestId("unreadable-data");
  await expect(section.getByRole("listitem")).toHaveCount(2);
  const items = section.getByRole("button", { name: /הורדת הנתונים/ });
  const first = await download(page, () => items.nth(0).click());
  expect(first.text).toBe(live);
  expect(first.name).toMatch(/^fit-os-unreadable-workouts-.*\.txt$/);
  const second = await download(page, () => items.nth(1).click());
  expect(second).toEqual({ name: "fit-os-unreadable-foodLogs-2026-12-01.txt", text: copy });

  await page.locator('input[type="file"]').setInputFiles({
    name: "x.json",
    mimeType: "application/json",
    buffer: Buffer.from(first.text),
  });
  await expect(page.getByText("קובץ הגיבוי לא תקין")).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(before);
});

test("the recovery section is absent when everything is readable", async ({ page }) => {
  await open(page, "/backup", { [WORKOUTS]: [workout("a", "2026-01-05")] });
  await expect(button(page, "ייצא גיבוי")).toBeVisible();
  await expect(page.getByTestId("unreadable-data")).toHaveCount(0);
});

/* ---------------------------- Unreadable data --------------------------- */

for (const [name, broken] of [
  ["cut off", '[{"id":"a","date":"2026-01-01"'],
  ["of the wrong kind", '{"a":1}'],
]) {
  test(`stored data that is ${name} is set aside, never overwritten`, async ({ page }) => {
    await open(page, "/nutrition/add?foodId=oats", { [LOGS]: broken, [WORKOUTS]: broken });
    const copies = () =>
      page.evaluate(
        (prefix) =>
          Object.keys(localStorage)
            .filter((k) => k.startsWith(prefix))
            .map((k) => localStorage.getItem(k)),
        `yfos:unreadable:${LOGS}:`,
      );
    // Without room for the copy, nothing is written.
    await page.evaluate(() => {
      const w = window as unknown as { free?: () => void };
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k: string, v: string) {
        if (k.startsWith("yfos:unreadable:")) throw new DOMException("full", "QuotaExceededError");
        original.call(this, k, v);
      };
      w.free = () => {
        Storage.prototype.setItem = original;
      };
    });
    await button(page, "שמירה ליומן").click();
    await expect(page.getByText("השמירה במכשיר נכשלה")).toBeVisible();
    expect(await raw(page, LOGS)).toBe(broken);

    await free(page);
    await button(page, "שמירה ליומן").click();
    await expect(page).toHaveURL(/\/nutrition$/);
    await expect(page.getByText(/לא היו קריאים/)).toBeVisible();
    expect(await copies()).toEqual([broken]);
    expect(await read(page, LOGS)).toHaveLength(1);

    // Screens that read it still open, and a backup leaves it out.
    await page.goto("/backup");
    await button(page, "ייצא גיבוי").click();
    await expect(page.getByText(/לא נכלל בגיבוי/)).toContainText("אימונים");
    expect(await raw(page, WORKOUTS)).toBe(broken);
  });
}

/* ------------------------------ A new day ------------------------------- */

test("the day changes at midnight and on return to the app", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-23T23:58:00") });
  await open(page, "/", {
    [SUPPS]: [CREATINE],
    [SUPP_LOGS]: [{ id: "l1", supplementId: "s1", date: "2026-12-23", takenAt: "x" }],
  });
  await expect(page.getByText("1 מתוך 1 סומנו")).toBeVisible();
  await page.clock.runFor(3 * 60_000);
  await expect(page.getByText("0 מתוך 1 סומנו")).toBeVisible();
  await expect(page.getByText("יום חמישי, 24 בדצמבר")).toBeVisible();
  await page.locator("li", { hasText: "קריאטין" }).getByRole("button").click();
  await expect(page.getByText("1 מתוך 1 סומנו")).toBeVisible();
  const dates = (await read(page, SUPP_LOGS)).map((l: { date: string }) => l.date);
  expect(dates).toEqual(["2026-12-23", "2026-12-24"]);

  await page.goto("/nutrition/water");
  await button(page, /כוס/).first().click();
  await page.getByPlaceholder(/./).first().fill("330");
  // Timers don't run while the app is in the background.
  await page.clock.setSystemTime(new Date("2026-12-25T08:00:00"));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByRole("button", { name: "מחיקת רשומה" })).toHaveCount(0);
  // What was being typed is still there.
  await expect(page.getByPlaceholder(/./).first()).toHaveValue("330");
  await button(page, /כוס/).first().click();
  await expect.poll(async () => (await read(page, WATER)).length).toBe(2);
  expect((await read(page, WATER)).map((l: { date: string }) => l.date).sort()).toEqual([
    "2026-12-24",
    "2026-12-25",
  ]);
});

test("the diary follows today, but keeps a day the user chose", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-23T23:58:00") });
  await open(page, "/nutrition");
  await expect(page.getByText("יום רביעי, 23 בדצמבר")).toBeVisible();
  await page.clock.runFor(3 * 60_000);
  await expect(page.getByText("יום חמישי, 24 בדצמבר")).toBeVisible();

  await page.goto("/nutrition?date=2026-12-20");
  await expect(page.getByText("יום ראשון, 20 בדצמבר")).toBeVisible();
  await page.clock.setSystemTime(new Date("2026-12-25T08:00:00"));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.clock.runFor(1000);
  await expect(page.getByText("יום ראשון, 20 בדצמבר")).toBeVisible();
  await page.getByRole("link", { name: "הוסף אוכל" }).click();
  await expect(page.getByTestId("diary-date")).toHaveText("יום ראשון, 20 בדצמבר");
});

/* -------------------------- Unfinished workouts ------------------------- */

for (const path of ["/workouts?start=tpl-legs", "/workouts?new=1"]) {
  test(`${path} asks about an unfinished workout first`, async ({ page }) => {
    await open(page, path, { [DRAFT_KEY]: DRAFT });
    await expect(page.getByText("נמצא אימון שלא נשמר")).toBeVisible();
    await expect(page.locator("#workout-title")).toHaveCount(0);
    await button(page, "חזרה").click();
    expect(await read(page, DRAFT_KEY)).toEqual(DRAFT);

    await page.goto(path);
    await button(page, "מחק טיוטה").click();
    await page.getByRole("dialog").getByRole("button", { name: "ביטול" }).click();
    expect(await read(page, DRAFT_KEY)).toEqual(DRAFT);
    await button(page, "מחק טיוטה").click();
    await page.getByRole("dialog").getByRole("button", { name: "מחק טיוטה" }).click();
    await page.locator("#workout-title").fill("החדש");
    await expect.poll(async () => (await read(page, DRAFT_KEY))?.title).toBe("החדש");
  });
}

test("the unfinished workout can be continued instead", async ({ page }) => {
  await open(page, "/workouts?start=tpl-legs", { [DRAFT_KEY]: DRAFT });
  await button(page, "המשך אימון").click();
  await expect(page.locator("#workout-title")).toHaveValue("אימון פתוח");
  await finishWorkout(page);
  await expect(page.getByTestId("workout-completion")).toBeVisible();
  expect((await read(page, WORKOUTS))[0].exercises).toEqual(DRAFT.entries);
});

/* ------------------------- Delete, restore, reset ----------------------- */

test("deleting a workout from history asks first", async ({ page }) => {
  await open(page, "/workouts?tab=history", {
    [WORKOUTS]: [workout("א", "2026-01-05"), workout("ב", "2026-01-06")],
  });
  await button(page, /אימון ב/).click();
  await button(page, "מחיקת אימון").click();
  const dialog = page.getByRole("dialog", { name: "למחוק את האימון?" });
  await dialog.getByRole("button", { name: "ביטול" }).click();
  expect(await read(page, WORKOUTS)).toHaveLength(2);
  await button(page, "מחיקת אימון").click();
  await dialog.getByRole("button", { name: "מחק אימון" }).click();
  await expect(button(page, /אימון ב/)).toHaveCount(0);
  expect(await read(page, WORKOUTS)).toEqual([workout("א", "2026-01-05")]);
});

async function loadBackup(page: Page, data: unknown) {
  await page.goto("/backup");
  await page.locator('input[type="file"]').setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ app: "Fit OS", backupVersion: 1, createdAt: "", source: "local", data }),
    ),
  });
}

test("a malformed backup is rejected and changes nothing", async ({ page }) => {
  await open(page, "/backup", { [WORKOUTS]: [workout("a", "2026-01-05")] });
  const before = await page.evaluate(() => JSON.stringify(localStorage));
  for (const data of [
    { workouts: { a: 1 } },
    { waterLogs: [], workouts: [{ ...workout("b", "2026-01-06"), exercises: null }] },
  ]) {
    await loadBackup(page, data);
    await expect(page.getByText("הגיבוי פגום (אימונים)")).toBeVisible();
    await expect(button(page, "שחזר עכשיו")).toHaveCount(0);
  }
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(before);
});

test("a refused restore leaves every part as it was", async ({ page }) => {
  await open(page, "/backup", { [WORKOUTS]: [workout("a", "2026-01-05")], [SUPPS]: [CREATINE] });
  await loadBackup(page, { workouts: [workout("b", "2026-01-06")], supplements: null, waterLogs: [] });
  await fill(page, [WATER]);
  await button(page, "שחזר עכשיו").click();
  await page.getByRole("dialog").getByRole("button", { name: "שחזר עכשיו" }).click();
  await expect(page.getByText("לא הצלחנו לשמור את הנתונים במכשיר")).toBeVisible();
  expect(await read(page, WORKOUTS)).toEqual([workout("a", "2026-01-05")]);
  expect(await read(page, SUPPS)).toEqual([CREATINE]);
});

test("backup validation accepts every version's data and rejects unusable data", () => {
  const log = {
    id: "f",
    date: "2026-06-12",
    mealType: "lunch",
    foodName: "אורז",
    quantityText: "100 גרם",
    protein: 3,
    carbs: 28,
    fat: 0,
  };
  const good: Record<string, unknown> = {
    settings: { theme: "system", weightUnit: "kg" },
    workouts: [workout("a", "2026-06-12")],
    nutritionLogs: [log],
    waterLogs: [{ date: "2026-06-13", totalMl: 0, entries: [] }],
    supplements: [CREATINE],
    activeWorkoutDraft: DRAFT,
    weeklyPlan: null,
    somethingNewer: 1,
  };
  expect(malformedModule(good)).toBeNull();
  expect(malformedModule({})).toBeNull();
  for (const [field, value] of [
    ["workouts", [null]],
    ["workouts", [workout("a", "2026-02-31")]],
    ["workouts", [{ ...workout("a", "2026-06-12"), exercises: [{ exerciseId: "x" }] }]],
    ["nutritionLogs", [{ ...log, protein: "3" }]],
    ["waterLogs", [{ date: "2026-06-13", totalMl: 5 }]],
    ["settings", []],
    ["settings", { waterPresets: [{}] }],
    ["supplements", ["x"]],
    ["activeWorkoutDraft", { title: "", updatedAt: "", entries: {} }],
    ["gymVisits", {}],
    ["personalProfile", "x"],
  ] as const) {
    expect(malformedModule({ ...good, [field]: value }), field).toBe(field);
  }
});

test("resetting everything also removes the unfinished workout and set-aside copies", async ({
  page,
}) => {
  await open(page, "/settings", {
    [DRAFT_KEY]: DRAFT,
    [WORKOUTS]: [workout("a", todayISO())],
    "yfos:unreadable:yfos:foodLogs:x": "{",
  });
  await button(page, "איפוס כל הנתונים").click();
  await button(page, /מחק הכל/).click();
  await expect.poll(() => raw(page, WORKOUTS)).toBeNull();
  expect(await raw(page, DRAFT_KEY)).toBeNull();
  expect(await raw(page, "yfos:unreadable:yfos:foodLogs:x")).toBeNull();
  await page.goto("/workouts");
  await expect(page.getByRole("tablist")).toBeVisible();
  await expect(button(page, "המשך אימון")).toHaveCount(0);
});
