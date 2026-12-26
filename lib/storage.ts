// All localStorage access for Yuval Fit OS lives here so the rest of the app
// stays storage-agnostic (easy to swap for IndexedDB / a backend later).

import {
  DEFAULT_SETTINGS,
  DEFAULT_WATER_PRESETS,
  type BodyMeasurement,
  type BodyValues,
  type CustomExercise,
  type CustomFood,
  type FavoriteFood,
  type FoodLog,
  type SavedFoodValue,
  type Settings,
  type ThemePreference,
  type Supplement,
  type SupplementLog,
  type WaterEntry,
  type WaterLog,
  type WaterPreset,
  type Weekday,
  type WeeklyPlan,
  type WeeklyPlanDay,
  type WorkoutEdit,
  type WorkoutSession,
  type WorkoutTemplate,
} from "./fitness-types";
import { ACTIVE_WORKOUT_DRAFT_KEY, getUnsavedWorkoutDraft } from "./active-workout-draft";
import { keepsAllMeasurements, sanitizeBodyMeasurements } from "./body-measurements";
import { sanitizeCustomExercises, sanitizeExerciseNotes } from "./exercise-library";
import { sanitizeCustomFoods, sanitizeProducts } from "./foods";
import { muscleGroupsForExercises } from "./seed-exercises";
import { DEFAULT_WORKOUT_TEMPLATES } from "./seed-templates";
import {
  defineStored,
  eraseAll,
  isRecord,
  readJSON,
  writeJSON,
  writeMany,
} from "./local-store";
import { createId } from "./utils";
import { sanitizeWeeklyPlan, WEEKDAYS } from "./weekly-plan";

const KEYS = {
  workouts: "yfos:workouts",
  foodLogs: "yfos:foodLogs",
  settings: "yfos:settings",
  workoutTemplates: "yfos:workout-templates:v1",
  weeklyPlan: "yfos:weekly-plan:v1",
  customExercises: "yfos:custom-exercises:v1",
  exerciseNotes: "yfos:exercise-notes:v1",
  savedFoodValues: "yfos:saved-food-values:v1",
  favoriteFoods: "yfos:favorite-foods:v1",
  customFoods: "yfos:custom-foods:v1",
  barcodeProducts: "yfos:barcode-products:v1",
  waterLogs: "yfos:water-logs:v1",
  supplements: "yfos:supplements:v1",
  supplementLogs: "yfos:supplement-logs:v1",
  bodyMeasurements: "yfos:body-measurements:v1",
} as const;

/** Map of `sourceFoodId` → the user's saved default values for that food. */
type SavedFoodValuesMap = Record<string, SavedFoodValue>;

/** Map of `sourceFoodId` → the favorite record for that food. */
type FavoriteFoodsMap = Record<string, FavoriteFood>;

defineStored(KEYS.workouts, Array.isArray);
defineStored(KEYS.foodLogs, Array.isArray);
defineStored(KEYS.settings, isRecord);
defineStored(KEYS.workoutTemplates, Array.isArray);
defineStored(KEYS.weeklyPlan, isRecord, (value) => {
  const days = (value as { days?: unknown }).days;
  return isRecord(days) && Object.keys(days).length === Object.keys(sanitizeWeeklyPlan(value).days).length;
});
// These are read entry by entry, leaving out the ones the app can't use.
const keepsAll = (sanitize: (value: unknown) => unknown[]) => (value: unknown) =>
  Array.isArray(value) && sanitize(value).length === value.length;
defineStored(KEYS.customExercises, Array.isArray, keepsAll(sanitizeCustomExercises));
defineStored(KEYS.customFoods, Array.isArray, keepsAll(sanitizeCustomFoods));
defineStored(KEYS.barcodeProducts, Array.isArray, keepsAll(sanitizeProducts));
defineStored(KEYS.exerciseNotes, isRecord, (value) =>
  Object.values(value as object).every((note) => typeof note === "string"),
);
defineStored(KEYS.savedFoodValues, isRecord);
defineStored(KEYS.favoriteFoods, isRecord);
defineStored(KEYS.waterLogs, Array.isArray);
defineStored(KEYS.supplements, Array.isArray);
defineStored(KEYS.supplementLogs, Array.isArray);
defineStored(KEYS.bodyMeasurements, Array.isArray, keepsAllMeasurements);

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

// Every function below that changes something returns whether it was stored. When it
// returns false, nothing changed.

/* ----------------------------- Workouts ----------------------------- */

export function getWorkouts(): WorkoutSession[] {
  const workouts = readJSON<WorkoutSession[]>(KEYS.workouts, []);
  // Newest first; on the same day, the one saved last.
  return [...workouts].reverse().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export function saveWorkout(session: WorkoutSession): boolean {
  const existing = readJSON<WorkoutSession[]>(KEYS.workouts, []);
  const index = existing.findIndex((w) => w.id === session.id);
  if (index >= 0) {
    existing[index] = session;
  } else {
    existing.push(session);
  }
  return writeJSON(KEYS.workouts, existing);
}

/**
 * Change a saved workout in place. Its id, position, template link, duration and
 * any other stored field stay as they are. Returns false, writing nothing, when the
 * record no longer exists or the storage refused.
 */
export function updateWorkout(id: string, edit: WorkoutEdit): boolean {
  const existing = readJSON<WorkoutSession[]>(KEYS.workouts, []);
  const index = existing.findIndex((w) => w.id === id);
  if (index < 0) return false;
  const before = existing[index];
  const { title, date, exercises } = edit;
  existing[index] = {
    ...before,
    title,
    date,
    exercises,
    muscleGroups: editedMuscleGroups(before, exercises),
  };
  return writeJSON(KEYS.workouts, existing);
}

/** Follows the exercises, keeping groups of ones no longer in the library. */
function editedMuscleGroups(
  before: WorkoutSession,
  exercises: WorkoutSession["exercises"],
): WorkoutSession["muscleGroups"] {
  const oldIds = before.exercises.map((e) => e.exerciseId);
  const newIds = exercises.map((e) => e.exerciseId);
  if (oldIds.join() === newIds.join()) return before.muscleGroups;
  const explained = muscleGroupsForExercises(oldIds);
  const unexplained = before.muscleGroups.filter((m) => !explained.includes(m));
  return [...new Set([...muscleGroupsForExercises(newIds), ...unexplained])];
}

export function deleteWorkout(id: string): boolean {
  const remaining = readJSON<WorkoutSession[]>(KEYS.workouts, []).filter(
    (w) => w.id !== id,
  );
  return writeJSON(KEYS.workouts, remaining);
}

/* ------------------------- Personal exercises ----------------------- */

/** Photos must not crowd out workouts, which share the browser's few MB. */
const MAX_CUSTOM_EXERCISE_CHARS = 1_000_000;

/** Every personal exercise, including removed ones that are still referenced. */
export function getCustomExercises(): CustomExercise[] {
  return sanitizeCustomExercises(readJSON<unknown>(KEYS.customExercises, null));
}

/** Create or update one. False, changing nothing, when there is no room for it. */
export function saveCustomExercise(exercise: CustomExercise): boolean {
  const before = getCustomExercises();
  const after = before.some((e) => e.id === exercise.id)
    ? before.map((e) => (e.id === exercise.id ? exercise : e))
    : [...before, exercise];
  const size = JSON.stringify(after).length;
  if (size > MAX_CUSTOM_EXERCISE_CHARS && size > JSON.stringify(before).length) return false;
  return writeJSON(KEYS.customExercises, after);
}

/**
 * Take a personal exercise out of the library. While a workout, a template or the
 * active workout names it, it is only archived so they keep its details.
 */
export function removeCustomExercise(id: string): boolean {
  const referenced =
    isBrowser() &&
    [
      ...[KEYS.workouts, KEYS.workoutTemplates, ACTIVE_WORKOUT_DRAFT_KEY].map((key) =>
        window.localStorage.getItem(key),
      ),
      JSON.stringify(getUnsavedWorkoutDraft()),
    ].some((stored) => stored?.includes(JSON.stringify(id)));
  const archivedAt = new Date().toISOString();
  const exercises = getCustomExercises().flatMap((e) =>
    e.id !== id ? [e] : referenced ? [{ ...e, archivedAt }] : [],
  );
  const notes = getExerciseNotes();
  const dropNote = !referenced && id in notes;
  if (dropNote) delete notes[id];
  return writeMany([
    [KEYS.customExercises, exercises],
    ...(dropNote ? [[KEYS.exerciseNotes, notes] as const] : []),
  ]);
}

/* -------------------------- Exercise notes -------------------------- */

/** Exercise id → personal note, for built-in and personal exercises alike. */
export function getExerciseNotes(): Record<string, string> {
  return sanitizeExerciseNotes(readJSON<unknown>(KEYS.exerciseNotes, null));
}

/** An empty note removes it. Returns whether it was stored. */
export function saveExerciseNote(exerciseId: string, note: string): boolean {
  const notes = getExerciseNotes();
  if (note.trim()) notes[exerciseId] = note;
  else if (exerciseId in notes) delete notes[exerciseId];
  else return true;
  return writeJSON(KEYS.exerciseNotes, notes);
}

/* ------------------------- Workout templates ------------------------ */

export function getWorkoutTemplates(): WorkoutTemplate[] {
  // The starter templates are only surfaced while the key has never been
  // written. The first mutation materializes the full list, so deleting or
  // editing a default template can never be undone by a re-seed.
  if (!isBrowser()) return [...DEFAULT_WORKOUT_TEMPLATES];
  if (window.localStorage.getItem(KEYS.workoutTemplates) === null) {
    return [...DEFAULT_WORKOUT_TEMPLATES];
  }
  return readJSON<WorkoutTemplate[]>(KEYS.workoutTemplates, []);
}

export function saveWorkoutTemplate(template: WorkoutTemplate): boolean {
  const existing = getWorkoutTemplates();
  const index = existing.findIndex((t) => t.id === template.id);
  if (index >= 0) {
    existing[index] = template;
  } else {
    existing.push(template);
  }
  return writeJSON(KEYS.workoutTemplates, existing);
}

/** Planned days outlive their template, and keep its latest name. */
export function deleteWorkoutTemplate(id: string): boolean {
  const templates = getWorkoutTemplates();
  const title = templates.find((t) => t.id === id)?.title;
  const days = { ...getWeeklyPlan().days };
  let renamed = false;
  for (const weekday of WEEKDAYS) {
    const day = days[weekday];
    if (title && day?.type === "workout" && day.templateId === id) {
      days[weekday] = { ...day, title };
      renamed = true;
    }
  }
  return writeMany([
    ...(renamed ? [[KEYS.weeklyPlan, { version: 1, days }] as const] : []),
    [KEYS.workoutTemplates, templates.filter((t) => t.id !== id)],
  ]);
}

/** Build (but do not persist) a template from a logged workout session. */
export function templateFromSession(session: WorkoutSession): WorkoutTemplate {
  return {
    id: createId("tpl"),
    title: session.title,
    muscleGroups: [...session.muscleGroups],
    exerciseIds: session.exercises.map((e) => e.exerciseId),
    createdAt: new Date().toISOString(),
  };
}

/* ---------------------------- Weekly plan --------------------------- */

export function getWeeklyPlan(): WeeklyPlan {
  return sanitizeWeeklyPlan(readJSON<unknown>(KEYS.weeklyPlan, null));
}

/** Assign one weekday, or clear it with `null`. */
export function saveWeeklyPlanDay(
  weekday: Weekday,
  day: WeeklyPlanDay | null,
): boolean {
  const days = { ...getWeeklyPlan().days };
  if (day) days[weekday] = day;
  else delete days[weekday];
  return writeJSON(KEYS.weeklyPlan, { version: 1, days } satisfies WeeklyPlan);
}

/* ----------------------------- Food logs ---------------------------- */

export function getFoodLogs(): FoodLog[] {
  const logs = readJSON<FoodLog[]>(KEYS.foodLogs, []);
  return [...logs].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export function getFoodLogsByDate(date: string): FoodLog[] {
  return getFoodLogs().filter((log) => log.date === date);
}

/** Add or replace entries, all of them or none. */
export function saveFoodLogs(logs: FoodLog[]): boolean {
  const existing = readJSON<FoodLog[]>(KEYS.foodLogs, []);
  for (const log of logs) {
    const index = existing.findIndex((l) => l.id === log.id);
    if (index >= 0) existing[index] = log;
    else existing.push(log);
  }
  return writeJSON(KEYS.foodLogs, existing);
}

export function deleteFoodLog(id: string): boolean {
  const remaining = readJSON<FoodLog[]>(KEYS.foodLogs, []).filter((l) => l.id !== id);
  return writeJSON(KEYS.foodLogs, remaining);
}

/** Put a deleted entry back before the one that followed it that day, or last. */
export function restoreFoodLog(log: FoodLog, nextId?: string): boolean {
  const logs = readJSON<FoodLog[]>(KEYS.foodLogs, []);
  if (logs.some((l) => l.id === log.id)) return true;
  const next = logs.findIndex((l) => l.id === nextId);
  logs.splice(next < 0 ? logs.length : next, 0, log);
  return writeJSON(KEYS.foodLogs, logs);
}

/* ------------------------ Saved food values ------------------------- */
// Personal, user-entered nutrition defaults for food-library items, keyed by
// `sourceFoodId`. Never inferred from images or external databases — see
// `docs/NUTRITION_SAVED_VALUES.md`. Kept separate from FoodLog so existing logs
// stay untouched and backward-compatible.

export function getSavedFoodValues(): SavedFoodValuesMap {
  return readJSON<SavedFoodValuesMap>(KEYS.savedFoodValues, {});
}

export function getSavedFoodValue(sourceFoodId: string): SavedFoodValue | undefined {
  if (!sourceFoodId) return undefined;
  return getSavedFoodValues()[sourceFoodId];
}

export function saveSavedFoodValue(value: SavedFoodValue): boolean {
  const existing = getSavedFoodValues();
  existing[value.sourceFoodId] = value;
  return writeJSON(KEYS.savedFoodValues, existing);
}

export function deleteSavedFoodValue(sourceFoodId: string): boolean {
  const existing = getSavedFoodValues();
  delete existing[sourceFoodId];
  return writeJSON(KEYS.savedFoodValues, existing);
}

export function clearSavedFoodValues(): boolean {
  return writeJSON(KEYS.savedFoodValues, null);
}

/* --------------------------- Personal foods -------------------------- */

// Foods saved from a barcode have their own key: their data may come from Open Food Facts,
// whose licence is easier to respect when it isn't mixed with anything else.

const getPersonalFoods = () => sanitizeCustomFoods(readJSON<unknown>(KEYS.customFoods, null));
const getProducts = () => sanitizeProducts(readJSON<unknown>(KEYS.barcodeProducts, null));

/** Personal foods, then products with a barcode. */
export function getCustomFoods(): CustomFood[] {
  return [...getPersonalFoods(), ...getProducts()];
}

/** Add or replace, newest first. Returns whether it was stored. */
export function saveCustomFood(food: CustomFood): boolean {
  const foods = food.product ? getProducts() : getPersonalFoods();
  const index = foods.findIndex((f) => f.id === food.id);
  if (index >= 0) foods[index] = food;
  else foods.unshift(food);
  return writeJSON(food.product ? KEYS.barcodeProducts : KEYS.customFoods, foods);
}

/** Diary entries hold their own name and values, so they are not affected. */
export function deleteCustomFood(id: string): boolean {
  const products = getProducts();
  const isProduct = products.some((f) => f.id === id);
  const favorites = getFavoriteFoods();
  const wasFavorite = id in favorites;
  if (wasFavorite) delete favorites[id];
  return writeMany([
    [
      isProduct ? KEYS.barcodeProducts : KEYS.customFoods,
      (isProduct ? products : getPersonalFoods()).filter((f) => f.id !== id),
    ],
    ...(wasFavorite ? [[KEYS.favoriteFoods, favorites] as const] : []),
  ]);
}

/* -------------------------- Favorite foods -------------------------- */
// Quick-access favorites for food-library items, keyed by `sourceFoodId`. This
// is favorite identity only — no nutrition values live here. Only library items
// can be favorited (manual logs have no stable id). See
// `docs/NUTRITION_FAVORITES.md`.

export function getFavoriteFoods(): FavoriteFoodsMap {
  return readJSON<FavoriteFoodsMap>(KEYS.favoriteFoods, {});
}

export function isFavoriteFood(sourceFoodId: string): boolean {
  if (!sourceFoodId) return false;
  return Boolean(getFavoriteFoods()[sourceFoodId]);
}

export function toggleFavoriteFood(sourceFoodId: string): boolean {
  if (!sourceFoodId) return true;
  const existing = getFavoriteFoods();
  if (existing[sourceFoodId]) {
    delete existing[sourceFoodId];
  } else {
    existing[sourceFoodId] = {
      sourceFoodId,
      addedAt: new Date().toISOString(),
    };
  }
  return writeJSON(KEYS.favoriteFoods, existing);
}

export function clearFavoriteFoods(): boolean {
  return writeJSON(KEYS.favoriteFoods, null);
}

/* ------------------------------ Water ------------------------------- */
// Daily hydration logs keyed by local ISO date. localStorage-only, no backend.
// `totalMl` is always recomputed from `entries`, so it can never drift out of
// sync. Days are independent — today reads today's date only and past days stay
// stored for future history. See `docs/WATER_TRACKING.md`.

function recomputeTotal(entries: WaterEntry[]): number {
  return entries.reduce((sum, entry) => sum + entry.amountMl, 0);
}

export function getWaterLogs(): WaterLog[] {
  const logs = readJSON<WaterLog[]>(KEYS.waterLogs, []);
  // Newest day first.
  return [...logs].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export function getWaterLogByDate(date: string): WaterLog | undefined {
  return readJSON<WaterLog[]>(KEYS.waterLogs, []).find((log) => log.date === date);
}

/** Append a drink to the given day, creating the day's record if needed. */
export function addWaterEntry(date: string, amountMl: number): boolean {
  const all = readJSON<WaterLog[]>(KEYS.waterLogs, []);
  const entry: WaterEntry = {
    id: createId("water"),
    amountMl,
    createdAt: new Date().toISOString(),
  };
  const index = all.findIndex((log) => log.date === date);
  if (index >= 0) {
    const entries = [...all[index].entries, entry];
    all[index] = { date, entries, totalMl: recomputeTotal(entries) };
  } else {
    all.push({ date, entries: [entry], totalMl: amountMl });
  }
  return writeJSON(KEYS.waterLogs, all);
}

/** Remove a single drink. Drops the whole day record once it has no entries. */
export function deleteWaterEntry(date: string, entryId: string): boolean {
  const all = readJSON<WaterLog[]>(KEYS.waterLogs, []);
  const index = all.findIndex((log) => log.date === date);
  if (index < 0) return true;
  const entries = all[index].entries.filter((e) => e.id !== entryId);
  if (entries.length === 0) {
    all.splice(index, 1);
  } else {
    all[index] = { date, entries, totalMl: recomputeTotal(entries) };
  }
  return writeJSON(KEYS.waterLogs, all);
}

/** Clear a single day entirely (used by the "reset today" action). */
export function resetWaterDay(date: string): boolean {
  const remaining = readJSON<WaterLog[]>(KEYS.waterLogs, []).filter(
    (log) => log.date !== date,
  );
  return writeJSON(KEYS.waterLogs, remaining);
}

/* -------------------------- Water presets --------------------------- */
// Personal quick-add presets, stored inside `Settings.waterPresets` (no new
// storage key). Falling back to DEFAULT_WATER_PRESETS keeps existing users —
// and the post-`resetAll` settings — on the defaults without ever overwriting a
// customized set. Presets are UI sugar only; they never touch water logs. See
// `docs/WATER_PRESETS.md`.

/** Resolve the active presets, falling back to defaults when none are stored. */
export function getWaterPresets(): WaterPreset[] {
  const presets = getSettings().waterPresets;
  return presets && presets.length > 0 ? presets : [...DEFAULT_WATER_PRESETS];
}

/* ---------------------------- Supplements --------------------------- */
// Personal supplement/medication tracking. localStorage-only, no backend, and
// crucially NO recommendations: the app never suggests items or dosages — it
// only records what the user already decided to track. Two keys: the catalogue
// of supplements and the date-based "taken" logs. At most one log exists per
// (supplementId, date). Both keys are in STORAGE_KEYS, so the global "reset all
// data" path clears them automatically. See `docs/SUPPLEMENTS_TRACKER.md`.

export function getSupplements(): Supplement[] {
  return readJSON<Supplement[]>(KEYS.supplements, []);
}

export function saveSupplement(supplement: Supplement): boolean {
  const existing = readJSON<Supplement[]>(KEYS.supplements, []);
  const index = existing.findIndex((s) => s.id === supplement.id);
  if (index >= 0) {
    existing[index] = supplement;
  } else {
    existing.push(supplement);
  }
  return writeJSON(KEYS.supplements, existing);
}

/** Remove a supplement and all of its taken-logs so history stays consistent. */
export function deleteSupplement(id: string): boolean {
  const remaining = readJSON<Supplement[]>(KEYS.supplements, []).filter(
    (s) => s.id !== id,
  );
  const logs = readJSON<SupplementLog[]>(KEYS.supplementLogs, []).filter(
    (l) => l.supplementId !== id,
  );
  return writeMany([
    [KEYS.supplements, remaining],
    [KEYS.supplementLogs, logs],
  ]);
}

export function getSupplementLogs(): SupplementLog[] {
  return readJSON<SupplementLog[]>(KEYS.supplementLogs, []);
}

export function isSupplementTaken(supplementId: string, date: string): boolean {
  return getSupplementLogs().some(
    (l) => l.supplementId === supplementId && l.date === date,
  );
}

/**
 * Toggle the taken state of one supplement for one day. Adds a single log when
 * unmarked, removes any matching log(s) when already marked. Other days are
 * never touched, so tomorrow always starts fresh.
 */
export function toggleSupplementTaken(
  supplementId: string,
  date: string,
): boolean {
  const all = readJSON<SupplementLog[]>(KEYS.supplementLogs, []);
  const taken = all.some(
    (l) => l.supplementId === supplementId && l.date === date,
  );
  const next = taken
    ? all.filter((l) => !(l.supplementId === supplementId && l.date === date))
    : [
        ...all,
        {
          id: createId("suplog"),
          supplementId,
          date,
          takenAt: new Date().toISOString(),
        },
      ];
  return writeJSON(KEYS.supplementLogs, next);
}

export function clearSupplements(): boolean {
  return writeJSON(KEYS.supplements, null);
}

export function clearSupplementLogs(): boolean {
  return writeJSON(KEYS.supplementLogs, null);
}

/* ------------------------- Body measurements ------------------------ */

/** Newest first. */
export function getBodyMeasurements(): BodyMeasurement[] {
  return sanitizeBodyMeasurements(readJSON<unknown>(KEYS.bodyMeasurements, null));
}

/**
 * Change the measurement with this id, or add one when `id` is null. A day has a single
 * measurement, so adding to a day that has one fills in and replaces only what is given.
 */
export function saveBodyMeasurement(id: string | null, date: string, values: BodyValues): boolean {
  const all = getBodyMeasurements();
  const before = all.find((m) => (id === null ? m.date === date : m.id === id));
  const measurement: BodyMeasurement = {
    ...(id === null ? before : undefined),
    ...values,
    id: before?.id ?? id ?? createId("body"),
    date,
    createdAt: before?.createdAt ?? new Date().toISOString(),
  };
  return writeJSON(KEYS.bodyMeasurements, [measurement, ...all.filter((m) => m !== before)]);
}

export function deleteBodyMeasurement(id: string): boolean {
  return writeJSON(
    KEYS.bodyMeasurements,
    getBodyMeasurements().filter((m) => m.id !== id),
  );
}

/* ------------------------------ Settings ---------------------------- */

/**
 * Coerce any stored theme into one of the two supported modes. The app used to
 * offer a "system" appearance mode (removed in Phase 3.xx); legacy settings may
 * still hold `theme: "system"` (or some other unexpected value). We sanitize on
 * read so the rest of the app only ever sees `light` / `dark` — old values are
 * migrated to `light` without crashing and without wiping any other settings.
 * We never persist "system" again: the next settings write stores the clean value.
 */
function sanitizeTheme(theme: unknown): ThemePreference {
  return theme === "dark" ? "dark" : "light";
}

export function getSettings(): Settings {
  const merged = {
    ...DEFAULT_SETTINGS,
    ...readJSON<Partial<Settings>>(KEYS.settings, {}),
  };
  return { ...merged, theme: sanitizeTheme(merged.theme) };
}

export function saveSettings(settings: Settings): boolean {
  return writeJSON(KEYS.settings, settings);
}

/* -------------------------- Maintenance ----------------------------- */

/** Erase everything stored here, the unfinished workout and any other given keys. */
export function resetAllData(otherKeys: readonly string[]): boolean {
  return eraseAll([...Object.values(KEYS), ACTIVE_WORKOUT_DRAFT_KEY, ...otherKeys]);
}

export interface StorageStatus {
  available: boolean;
  workoutCount: number;
  foodLogCount: number;
  approxBytes: number;
}

export function getStorageStatus(): StorageStatus {
  if (!isBrowser()) {
    return { available: false, workoutCount: 0, foodLogCount: 0, approxBytes: 0 };
  }
  let approxBytes = 0;
  Object.values(KEYS).forEach((key) => {
    approxBytes += (window.localStorage.getItem(key)?.length ?? 0) * 2; // UTF-16
  });
  return {
    available: true,
    workoutCount: getWorkouts().length,
    foodLogCount: getFoodLogs().length,
    approxBytes,
  };
}

export { KEYS as STORAGE_KEYS };
