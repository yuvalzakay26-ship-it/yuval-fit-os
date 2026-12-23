// All localStorage access for Yuval Fit OS lives here so the rest of the app
// stays storage-agnostic (easy to swap for IndexedDB / a backend later).

import {
  DEFAULT_SETTINGS,
  DEFAULT_WATER_PRESETS,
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
import { ACTIVE_WORKOUT_DRAFT_KEY } from "./active-workout-draft";
import { sanitizeCustomExercises, sanitizeExerciseNotes } from "./exercise-library";
import { sanitizeCustomFoods, sanitizeProducts } from "./foods";
import { muscleGroupsForExercises } from "./seed-exercises";
import { DEFAULT_WORKOUT_TEMPLATES } from "./seed-templates";
import { createId } from "./utils";
import { sanitizeWeeklyPlan } from "./weekly-plan";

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
} as const;

/** Map of `sourceFoodId` → the user's saved default values for that food. */
type SavedFoodValuesMap = Record<string, SavedFoodValue>;

/** Map of `sourceFoodId` → the favorite record for that food. */
type FavoriteFoodsMap = Record<string, FavoriteFood>;

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function readJSON<T>(key: string, fallback: T): T {
  if (!isBrowser()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Returns whether the value was stored; most callers ignore a full storage. */
function writeJSON<T>(key: string, value: T): boolean {
  if (!isBrowser()) return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/* ----------------------------- Workouts ----------------------------- */

export function getWorkouts(): WorkoutSession[] {
  const workouts = readJSON<WorkoutSession[]>(KEYS.workouts, []);
  // Newest first; on the same day, the one saved last.
  return [...workouts].reverse().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export function saveWorkout(session: WorkoutSession): WorkoutSession[] {
  const existing = readJSON<WorkoutSession[]>(KEYS.workouts, []);
  const index = existing.findIndex((w) => w.id === session.id);
  if (index >= 0) {
    existing[index] = session;
  } else {
    existing.push(session);
  }
  writeJSON(KEYS.workouts, existing);
  return getWorkouts();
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

export function deleteWorkout(id: string): WorkoutSession[] {
  const remaining = readJSON<WorkoutSession[]>(KEYS.workouts, []).filter(
    (w) => w.id !== id,
  );
  writeJSON(KEYS.workouts, remaining);
  return getWorkouts();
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
export function removeCustomExercise(id: string): void {
  const referenced =
    isBrowser() &&
    [KEYS.workouts, KEYS.workoutTemplates, ACTIVE_WORKOUT_DRAFT_KEY].some((key) =>
      window.localStorage.getItem(key)?.includes(JSON.stringify(id)),
    );
  const archivedAt = new Date().toISOString();
  writeJSON(
    KEYS.customExercises,
    getCustomExercises().flatMap((e) =>
      e.id !== id ? [e] : referenced ? [{ ...e, archivedAt }] : [],
    ),
  );
  if (!referenced) saveExerciseNote(id, "");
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

export function saveWorkoutTemplate(template: WorkoutTemplate): WorkoutTemplate[] {
  const existing = getWorkoutTemplates();
  const index = existing.findIndex((t) => t.id === template.id);
  if (index >= 0) {
    existing[index] = template;
  } else {
    existing.push(template);
  }
  writeJSON(KEYS.workoutTemplates, existing);
  return getWorkoutTemplates();
}

export function deleteWorkoutTemplate(id: string): WorkoutTemplate[] {
  const remaining = getWorkoutTemplates().filter((t) => t.id !== id);
  writeJSON(KEYS.workoutTemplates, remaining);
  return getWorkoutTemplates();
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
): WeeklyPlan {
  const days = { ...getWeeklyPlan().days };
  if (day) days[weekday] = day;
  else delete days[weekday];
  writeJSON<WeeklyPlan>(KEYS.weeklyPlan, { version: 1, days });
  return getWeeklyPlan();
}

/* ----------------------------- Food logs ---------------------------- */

export function getFoodLogs(): FoodLog[] {
  const logs = readJSON<FoodLog[]>(KEYS.foodLogs, []);
  return [...logs].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export function getFoodLogsByDate(date: string): FoodLog[] {
  return getFoodLogs().filter((log) => log.date === date);
}

export function saveFoodLog(log: FoodLog): FoodLog[] {
  const existing = readJSON<FoodLog[]>(KEYS.foodLogs, []);
  const index = existing.findIndex((l) => l.id === log.id);
  if (index >= 0) {
    existing[index] = log;
  } else {
    existing.push(log);
  }
  writeJSON(KEYS.foodLogs, existing);
  return getFoodLogs();
}

export function deleteFoodLog(id: string): FoodLog[] {
  const remaining = readJSON<FoodLog[]>(KEYS.foodLogs, []).filter((l) => l.id !== id);
  writeJSON(KEYS.foodLogs, remaining);
  return getFoodLogs();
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

export function saveSavedFoodValue(value: SavedFoodValue): SavedFoodValuesMap {
  const existing = getSavedFoodValues();
  existing[value.sourceFoodId] = value;
  writeJSON(KEYS.savedFoodValues, existing);
  return getSavedFoodValues();
}

export function deleteSavedFoodValue(sourceFoodId: string): SavedFoodValuesMap {
  const existing = getSavedFoodValues();
  delete existing[sourceFoodId];
  writeJSON(KEYS.savedFoodValues, existing);
  return getSavedFoodValues();
}

export function clearSavedFoodValues(): void {
  if (!isBrowser()) return;
  window.localStorage.removeItem(KEYS.savedFoodValues);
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
export function deleteCustomFood(id: string): void {
  const products = getProducts();
  const isProduct = products.some((f) => f.id === id);
  writeJSON(
    isProduct ? KEYS.barcodeProducts : KEYS.customFoods,
    (isProduct ? products : getPersonalFoods()).filter((f) => f.id !== id),
  );
  const favorites = getFavoriteFoods();
  if (id in favorites) toggleFavoriteFood(id);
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

/** Toggle a food's favorite state, returning the updated map. */
export function toggleFavoriteFood(sourceFoodId: string): FavoriteFoodsMap {
  if (!sourceFoodId) return getFavoriteFoods();
  const existing = getFavoriteFoods();
  if (existing[sourceFoodId]) {
    delete existing[sourceFoodId];
  } else {
    existing[sourceFoodId] = {
      sourceFoodId,
      addedAt: new Date().toISOString(),
    };
  }
  writeJSON(KEYS.favoriteFoods, existing);
  return getFavoriteFoods();
}

export function clearFavoriteFoods(): void {
  if (!isBrowser()) return;
  window.localStorage.removeItem(KEYS.favoriteFoods);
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
export function addWaterEntry(date: string, amountMl: number): WaterLog[] {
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
  writeJSON(KEYS.waterLogs, all);
  return getWaterLogs();
}

/** Remove a single drink. Drops the whole day record once it has no entries. */
export function deleteWaterEntry(date: string, entryId: string): WaterLog[] {
  const all = readJSON<WaterLog[]>(KEYS.waterLogs, []);
  const index = all.findIndex((log) => log.date === date);
  if (index >= 0) {
    const entries = all[index].entries.filter((e) => e.id !== entryId);
    if (entries.length === 0) {
      all.splice(index, 1);
    } else {
      all[index] = { date, entries, totalMl: recomputeTotal(entries) };
    }
    writeJSON(KEYS.waterLogs, all);
  }
  return getWaterLogs();
}

/** Clear a single day entirely (used by the "reset today" action). */
export function resetWaterDay(date: string): WaterLog[] {
  const remaining = readJSON<WaterLog[]>(KEYS.waterLogs, []).filter(
    (log) => log.date !== date,
  );
  writeJSON(KEYS.waterLogs, remaining);
  return getWaterLogs();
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

/** Persist a new set of presets onto settings, returning the saved settings. */
export function saveWaterPresets(presets: WaterPreset[]): Settings {
  return saveSettings({ ...getSettings(), waterPresets: presets });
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

export function saveSupplement(supplement: Supplement): Supplement[] {
  const existing = readJSON<Supplement[]>(KEYS.supplements, []);
  const index = existing.findIndex((s) => s.id === supplement.id);
  if (index >= 0) {
    existing[index] = supplement;
  } else {
    existing.push(supplement);
  }
  writeJSON(KEYS.supplements, existing);
  return getSupplements();
}

/** Remove a supplement and all of its taken-logs so history stays consistent. */
export function deleteSupplement(id: string): Supplement[] {
  const remaining = readJSON<Supplement[]>(KEYS.supplements, []).filter(
    (s) => s.id !== id,
  );
  writeJSON(KEYS.supplements, remaining);
  const logs = readJSON<SupplementLog[]>(KEYS.supplementLogs, []).filter(
    (l) => l.supplementId !== id,
  );
  writeJSON(KEYS.supplementLogs, logs);
  return getSupplements();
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
): SupplementLog[] {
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
  writeJSON(KEYS.supplementLogs, next);
  return getSupplementLogs();
}

export function clearSupplements(): void {
  if (!isBrowser()) return;
  window.localStorage.removeItem(KEYS.supplements);
}

export function clearSupplementLogs(): void {
  if (!isBrowser()) return;
  window.localStorage.removeItem(KEYS.supplementLogs);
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

export function saveSettings(settings: Settings): Settings {
  writeJSON(KEYS.settings, settings);
  return settings;
}

/* -------------------------- Maintenance ----------------------------- */

export function resetAllData(): void {
  if (!isBrowser()) return;
  Object.values(KEYS).forEach((key) => window.localStorage.removeItem(key));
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
