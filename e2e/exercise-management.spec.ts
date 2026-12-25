import { test, expect, type Page } from "@playwright/test";
import type { CustomExercise, SetEntry, WorkoutSession } from "../lib/fitness-types";
import {
  customToExercise,
  replaceExercise,
  sanitizeCustomExercises,
  suggestAlternatives,
} from "../lib/exercise-library";
import { muscleWeek } from "../lib/muscle-analytics";
import { getExerciseById, SEED_EXERCISES, setCustomExerciseSource } from "../lib/seed-exercises";
import { finishWorkout, seedWelcomeSeen } from "./fixtures";

// Personal exercises, notes, replacement and screen wake lock (docs/EXERCISE_MANAGEMENT.md).
const CUSTOM_KEY = "yfos:custom-exercises:v1";
const NOTES_KEY = "yfos:exercise-notes:v1";
const DRAFT_KEY = "yfos:active-workout-draft:v1";
const WORKOUTS_KEY = "yfos:workouts";
const NOW = new Date(2026, 11, 23, 10, 0, 0);

const set = (setNumber: number, weightKg: number, reps: number, completed = false): SetEntry => ({
  setNumber,
  weightKg,
  reps,
  completed,
});
const CUSTOM: CustomExercise = {
  id: "cex_1",
  name: "חתירה ביתית",
  muscleGroup: "back",
  secondaryMuscles: ["biceps"],
  equipment: "dumbbell",
  createdAt: "2026-12-01T08:00:00.000Z",
};
const workout = (id: string, exerciseId: string, sets: SetEntry[]): WorkoutSession => ({
  id,
  date: "2026-12-22",
  title: "אימון",
  muscleGroups: ["back"],
  exercises: [{ exerciseId, sets }],
});
const draft = (...entries: Array<{ exerciseId: string; sets: SetEntry[] }>) => ({
  version: 1,
  updatedAt: NOW.toISOString(),
  startedAt: NOW.getTime(),
  title: "אימון",
  entries,
});

/* -------------------------------- Logic -------------------------------- */

test("replacing keeps completed sets with the original exercise", () => {
  const other = { exerciseId: "squat", sets: [set(1, 80, 5)] };
  const entries = [
    { exerciseId: "lat-pulldown", sets: [set(1, 40, 10, true), set(2, 45, 8), set(3, 45, 8, true), set(4, 45, 8)] },
    other,
  ];
  expect(replaceExercise(entries, "lat-pulldown", "pull-ups", [set(1, 0, 9, true)])).toEqual([
    { exerciseId: "lat-pulldown", sets: [set(1, 40, 10, true), set(2, 45, 8, true)] },
    { exerciseId: "pull-ups", sets: [set(1, 0, 9), set(2, 0, 9)] },
    other,
  ]);
  expect(replaceExercise([other], "squat", "leg-press", null)).toEqual([
    { exerciseId: "leg-press", sets: [set(1, 0, 0)] },
  ]);
  // Already in the workout: nothing happens.
  expect(replaceExercise(entries, "lat-pulldown", "squat", null)).toBe(entries);
});

test("alternatives share the primary group, closest first", () => {
  const target = getExerciseById("lat-pulldown")!;
  const all = suggestAlternatives(target, SEED_EXERCISES, new Set(["pull-ups"]), 100);
  expect(all.length).toBeGreaterThan(3);
  expect(all.every((e) => e.muscleGroup === "back")).toBe(true);
  expect(all.map((e) => e.id)).not.toContain("lat-pulldown");
  expect(all.map((e) => e.id)).not.toContain("pull-ups");
  expect(all[0].equipment).toBe("cable");
  expect(suggestAlternatives(target, SEED_EXERCISES, new Set())).toHaveLength(6);
});

test("personal exercises are validated and counted, also when archived", () => {
  const archived = { ...CUSTOM, archivedAt: "2026-12-10T08:00:00.000Z" };
  expect(
    sanitizeCustomExercises([
      archived,
      archived,
      null,
      { ...CUSTOM, id: "x", muscleGroup: "toString" },
      { ...CUSTOM, id: "y", image: "https://example.com/a.png" },
    ]),
  ).toEqual([archived, { ...CUSTOM, id: "y" }]);
  expect(sanitizeCustomExercises({})).toEqual([]);

  setCustomExerciseSource(() => [customToExercise(archived)]);
  const week = muscleWeek([workout("w", CUSTOM.id, [set(1, 20, 10, true), set(2, 20, 10)])], 0, NOW);
  setCustomExerciseSource(() => []);
  expect(week).toMatchObject({ totalSets: 1, unassigned: 0 });
  expect(week.groups.back.primary).toBe(1);
  expect(week.groups.biceps.secondary).toBe(1);
});

/* ---------------------------------- UI --------------------------------- */

const read = (page: Page, key: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), key);
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

async function seed(page: Page, data: Record<string, unknown>) {
  await page.clock.install({ time: NOW });
  await seedWelcomeSeen(page);
  await page.addInitScript((entries) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, JSON.stringify(v));
  }, data);
}
async function resume(page: Page) {
  await page.goto("/workouts");
  await button(page, "המשך אימון").click();
  await expect(page.locator("#workout-title")).toBeVisible();
  // Taps right after the screen appears are ignored (see useGhostTapGuard).
  await page.waitForTimeout(450);
}

test("a personal exercise: create with a photo, edit, use, remove and put back", async ({ page }) => {
  await seed(page, {});
  await page.goto("/exercises");
  await button(page, "תרגיל אישי חדש").click();
  const form = page.getByRole("dialog", { name: "תרגיל אישי חדש" });
  await expect(form.getByRole("button", { name: "שמירת תרגיל" })).toBeDisabled();
  await form.getByLabel("שם התרגיל").fill("חתירה ביתית");
  await form.getByLabel("שריר ראשי").selectOption("back");
  await form.getByLabel("ציוד").selectOption("dumbbell");
  await form.getByRole("button", { name: "יד קדמית" }).click();
  await form.getByLabel("הערות (לא חובה)").fill("ידית רחבה");
  await form.locator("input[type=file]").setInputFiles("public/exercises/back/lat-pulldown.webp");
  await expect(form.getByRole("button", { name: "החלפת תמונה" })).toBeVisible();
  await form.getByRole("button", { name: "שמירת תרגיל" }).click();
  await expect(form).toBeHidden();

  const [stored] = await read(page, CUSTOM_KEY);
  expect(stored).toMatchObject({
    name: "חתירה ביתית",
    muscleGroup: "back",
    secondaryMuscles: ["biceps"],
    equipment: "dumbbell",
  });
  expect(stored.image).toMatch(/^data:image\/jpeg;base64,/);
  expect(stored.image.length).toBeLessThanOrEqual(60_000);
  expect(await read(page, NOTES_KEY)).toEqual({ [stored.id]: "ידית רחבה" });

  // Edit.
  await button(page, "אישיים").click();
  await button(page, /חתירה ביתית/).first().click();
  await button(page, "עריכה").last().click();
  await page.getByLabel("שם התרגיל").fill("חתירה בבית");
  await button(page, "שמירת תרגיל").click();
  await expect(button(page, /חתירה בבית/).first()).toBeVisible();
  expect((await read(page, CUSTOM_KEY))[0].id).toBe(stored.id);

  // Template → workout → history.
  await page.goto("/workouts?tab=templates");
  await button(page, "תבנית חדשה").click();
  await page.getByLabel("שם התבנית").fill("ביתי");
  await page.getByLabel("הוספת תרגיל מהספרייה").selectOption(stored.id);
  await button(page, "שמירת תבנית").click();
  await page.evaluate(
    ([key, session]) => localStorage.setItem(key as string, JSON.stringify([session])),
    [WORKOUTS_KEY, workout("w1", stored.id, [set(1, 22.5, 10, true)])] as const,
  );

  // Remove: gone from the library, kept wherever it is used.
  await page.goto("/exercises");
  await button(page, /חתירה בבית/).first().click();
  await button(page, "הסרה").click();
  await page.getByRole("dialog").getByRole("button", { name: "הסרה" }).click();
  await expect(button(page, /חתירה בבית/)).toHaveCount(0);
  await page.goto("/progress");
  await expect(page.getByTestId("muscle-analytics").locator("[data-muscle=back]")).toContainText("סט אחד");
  await page.locator(`a[href^="/exercises/${stored.id}"]`).click();
  await expect(page.getByRole("heading", { name: "חתירה בבית" })).toBeVisible();
  await expect(page.getByTestId("exercise-summary")).toContainText('22.5 ק"ג × 10');
  await button(page, "החזרה לספרייה").click();
  await expect(page.getByText("התרגיל הוסר מהספרייה.")).toBeHidden();
  await page.goto("/exercises");
  await expect(button(page, /חתירה בבית/).first()).toBeVisible();
});

test("an unused personal exercise is deleted; leaving the form asks first", async ({ page }) => {
  await seed(page, { [CUSTOM_KEY]: [CUSTOM], [NOTES_KEY]: { cex_1: "א", squat: "ב" } });
  await page.goto("/exercises");
  await button(page, "תרגיל אישי חדש").click();
  await page.getByLabel("שם התרגיל").fill("חדש");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "לצאת בלי לשמור?" }).getByRole("button", { name: "צא בלי לשמור" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await button(page, /חתירה ביתית/).first().click();
  await button(page, "הסרה").click();
  await page.getByRole("dialog").getByRole("button", { name: "הסרה" }).click();
  await expect(button(page, /חתירה ביתית/)).toHaveCount(0);
  expect(await read(page, CUSTOM_KEY)).toEqual([]);
  expect(await read(page, NOTES_KEY)).toEqual({ squat: "ב" });
});

test("notes are edited inside the workout and stay with the exercise", async ({ page }) => {
  await seed(page, { [DRAFT_KEY]: draft({ exerciseId: "squat", sets: [set(1, 60, 5)] }) });
  await resume(page);
  await button(page, /^הוספת הערה אישית/).click();
  await page.getByRole("textbox", { name: /^הערה אישית/ }).fill("מושב 4");
  // Saved without pressing "done", and the workout is untouched.
  expect(await read(page, NOTES_KEY)).toEqual({ squat: "מושב 4" });
  await button(page, "סיום").click();
  await expect(button(page, "עריכת הערה אישית: מושב 4")).toBeVisible();
  await expect(page.getByLabel('משקל (ק"ג), סט 1')).toHaveValue("60");

  await resume(page);
  await button(page, "עריכת הערה אישית: מושב 4").click();
  await page.getByRole("textbox", { name: /^הערה אישית/ }).fill("");
  await button(page, "סיום").click();
  await expect(button(page, /^הוספת הערה אישית/)).toBeVisible();
  expect(await read(page, NOTES_KEY)).toEqual({});
});

test("replacing mid-workout suggests alternatives and keeps what was done", async ({ page }) => {
  const original = getExerciseById("lat-pulldown")!.nameHe;
  const pullUps = getExerciseById("pull-ups")!.nameHe;
  await seed(page, {
    [WORKOUTS_KEY]: [workout("w1", "pull-ups", [set(1, 0, 9, true)])],
    [DRAFT_KEY]: draft({ exerciseId: "lat-pulldown", sets: [set(1, 40, 10), set(2, 45, 8), set(3, 45, 8)] }),
  });
  await resume(page);
  await button(page, "סימון סט כבוצע").first().click();
  await expect(page.getByRole("region", { name: "טיימר מנוחה" })).toBeVisible();
  await button(page, `אפשרויות לתרגיל ${original}`).click();
  await page.getByRole("menuitem", { name: "החלפת תרגיל" }).click();
  const picker = page.getByRole("dialog", { name: "החלפת תרגיל" });
  await expect(picker).toContainText("חלופות מומלצות");
  await expect(picker).toContainText("הסט שכבר ביצעת יישאר בתרגיל המקורי");
  await picker.getByLabel("חיפוש תרגיל בספרייה").fill(pullUps);
  await picker.getByRole("button", { name: `החלפה בתרגיל ${pullUps}`, exact: true }).click();
  await expect(picker).toBeHidden();
  // The rest that the completed set started goes on.
  await expect(page.getByRole("region", { name: "טיימר מנוחה" })).toBeVisible();
  await expect(card(page, original)).toHaveAttribute("data-done", "true");
  await expect(card(page, pullUps).getByLabel("חזרות, סט 2")).toHaveValue("9");

  await finishWorkout(page);
  await expect.poll(async () => (await read(page, WORKOUTS_KEY)).length).toBe(2);
  const saved = (await read(page, WORKOUTS_KEY))[1];
  expect(saved.exercises).toEqual([
    { exerciseId: "lat-pulldown", sets: [set(1, 40, 10, true)] },
    { exerciseId: "pull-ups", sets: [set(1, 0, 9), set(2, 0, 9)] },
  ]);
});

test("a personal exercise created while replacing takes its place", async ({ page }) => {
  const original = getExerciseById("squat")!.nameHe;
  await seed(page, { [DRAFT_KEY]: draft({ exerciseId: "squat", sets: [set(1, 60, 5), set(2, 60, 5)] }) });
  await resume(page);
  await button(page, `אפשרויות לתרגיל ${original}`).click();
  await page.getByRole("menuitem", { name: "החלפת תרגיל" }).click();
  await button(page, "תרגיל אישי חדש").click();
  // Escape closes only the form.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "החלפת תרגיל" })).toBeVisible();
  await button(page, "תרגיל אישי חדש").click();
  await page.getByLabel("שם התרגיל").fill("סקוואט ביתי");
  await page.getByLabel("שריר ראשי").selectOption("legs");
  await page.getByLabel("ציוד").selectOption("bodyweight");
  await button(page, "שמירת תרגיל").click();
  await expect(card(page, "סקוואט ביתי").getByLabel("חזרות, סט 2")).toBeVisible();
  await expect(card(page, original)).toHaveCount(0);
});

type LockLog = { requests: number; releases: number };
test("the screen stays on only during the workout, when enabled", async ({ page }) => {
  await seed(page, { [DRAFT_KEY]: draft({ exerciseId: "squat", sets: [set(1, 60, 5)] }) });
  await page.addInitScript(() => {
    const log = { requests: 0, releases: 0 };
    Object.assign(window, { lockLog: log });
    Object.defineProperty(navigator, "wakeLock", {
      value: {
        request: async () => {
          log.requests += 1;
          const lock = {
            released: false,
            release: async () => {
              lock.released = true;
              log.releases += 1;
            },
          };
          Object.assign(window, { lock });
          return lock;
        },
      },
    });
  });
  const log = () => page.evaluate(() => (window as unknown as { lockLog: LockLog }).lockLog);
  await resume(page);
  expect(await log()).toEqual({ requests: 0, releases: 0 });
  await button(page, "הגדרות אימון").click();
  await page.getByLabel("השארת המסך דלוק באימון").check();
  await expect.poll(log).toEqual({ requests: 1, releases: 0 });

  // The browser drops the lock in the background; coming back takes a new one.
  await page.evaluate(() => {
    (window as unknown as { lock: { released: boolean } }).lock.released = true;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(log).toEqual({ requests: 2, releases: 0 });

  await button(page, "יציאה").click();
  await button(page, "צא — הטיוטה נשמרה").click();
  await expect.poll(log).toEqual({ requests: 2, releases: 1 });
  await button(page, "המשך אימון").click();
  await expect.poll(log).toEqual({ requests: 3, releases: 1 });
  await finishWorkout(page);
  await expect.poll(log).toEqual({ requests: 3, releases: 2 });
  expect((await read(page, "yfos:settings")).keepScreenAwake).toBe(true);
});

test("without wake lock support the option is off and explained", async ({ page }) => {
  await seed(page, {
    "yfos:settings": { keepScreenAwake: true },
    [DRAFT_KEY]: draft({ exerciseId: "squat", sets: [set(1, 60, 5)] }),
  });
  await page.addInitScript(() => {
    delete (Navigator.prototype as unknown as Record<string, unknown>).wakeLock;
  });
  await resume(page);
  await button(page, "הגדרות אימון").click();
  await expect(page.getByLabel("השארת המסך דלוק באימון")).toBeDisabled();
  await expect(page.getByLabel("השארת המסך דלוק באימון")).not.toBeChecked();
  await expect(page.getByText("לא נתמך בדפדפן הזה")).toBeVisible();
});

/* -------------------------------- Backup ------------------------------- */

async function restore(page: Page, backup: unknown) {
  await page.goto("/backup");
  await page.locator("input[type=file]").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await button(page, "שחזר עכשיו").click();
  await page.getByRole("dialog").getByRole("button").filter({ hasText: /שחזר|החלף/ }).click();
}

test("backup carries the new data; older backups leave it alone; a full device changes nothing", async ({
  page,
}) => {
  const custom = [{ ...CUSTOM, image: "data:image/jpeg;base64,AAAA" }];
  const notes = { squat: "מושב 4" };
  await seed(page, {
    [CUSTOM_KEY]: custom,
    [NOTES_KEY]: notes,
    "yfos:settings": { theme: "light", keepScreenAwake: true },
  });
  await page.goto("/backup");
  const download = page.waitForEvent("download");
  await button(page, "ייצא גיבוי").click();
  const chunks: Buffer[] = [];
  for await (const chunk of await (await download).createReadStream()) chunks.push(chunk as Buffer);
  const backup = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  expect(backup.backupVersion).toBe(1);
  expect(backup.data.customExercises).toEqual(custom);
  expect(backup.data.exerciseNotes).toEqual(notes);

  await page.evaluate((keys) => keys.forEach((k) => localStorage.removeItem(k)), [CUSTOM_KEY, NOTES_KEY, "yfos:settings"]);
  await restore(page, backup);
  await expect(page.getByText("הגיבוי שוחזר בהצלחה")).toBeVisible();
  expect(await read(page, CUSTOM_KEY)).toEqual(custom);
  expect(await read(page, NOTES_KEY)).toEqual(notes);
  expect((await read(page, "yfos:settings")).keepScreenAwake).toBe(true);

  const { customExercises: _c, exerciseNotes: _n, ...older } = backup.data;
  expect([_c, _n]).toEqual([custom, notes]);
  await restore(page, { ...backup, data: older });
  await expect(page.getByText("הגיבוי שוחזר בהצלחה")).toBeVisible();
  expect(await read(page, CUSTOM_KEY)).toEqual(custom);
  expect(await read(page, NOTES_KEY)).toEqual(notes);

  const huge = { id: "s", name: "x".repeat(6_000_000), category: "other", isActive: true };
  const tooBig = { ...backup.data, workouts: [], supplements: [huge] };
  await page.evaluate((k) => localStorage.setItem(k, '[{"id":"keep"}]'), WORKOUTS_KEY);
  await restore(page, { ...backup, data: tooBig });
  await expect(page.getByText("לא הצלחנו לשמור את הנתונים במכשיר")).toBeVisible();
  expect(await read(page, WORKOUTS_KEY)).toEqual([{ id: "keep" }]);
  expect(await read(page, CUSTOM_KEY)).toEqual(custom);
});

/* -------------------------------- Layout ------------------------------- */

for (const theme of ["light", "dark"]) {
  test(`fits 360px, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await seed(page, {
      "yfos:settings": { theme },
      [CUSTOM_KEY]: [CUSTOM],
      [NOTES_KEY]: { squat: "מושב 4, אחיזה צרה, לרדת לאט ולעצור שנייה למטה" },
      [DRAFT_KEY]: draft(
        { exerciseId: "squat", sets: [set(1, 60, 5, true), set(2, 60, 5)] },
        { exerciseId: CUSTOM.id, sets: [set(1, 20, 10)] },
      ),
    });
    const shot = async (name: string) => {
      await page.screenshot({ path: `qa/screens/manage-${name}-${theme}.png`, animations: "disabled" });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      ).toBeLessThanOrEqual(1);
    };
    await resume(page);
    await button(page, "הגדרות אימון").click();
    await shot("workout");
    await button(page, `אפשרויות לתרגיל ${getExerciseById("squat")!.nameHe}`).click();
    await page.getByRole("menuitem", { name: "החלפת תרגיל" }).click();
    await shot("replace");
    await button(page, "תרגיל אישי חדש").click();
    await shot("form");
  });
}
