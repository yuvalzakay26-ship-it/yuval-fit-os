"use client";

// Reactive layer over `storage.ts` using useSyncExternalStore. This keeps
// localStorage as the source of truth while letting components subscribe
// without setState-in-effect, and stays SSR-safe (server snapshots are stable
// constants, the client snapshot swaps in after hydration).

import { useMemo, useSyncExternalStore } from "react";
import {
  DEFAULT_SETTINGS,
  DEFAULT_WATER_GOAL_ML,
  DEFAULT_WATER_PRESETS,
  type BodyMeasurement,
  type BodyValues,
  type CustomExercise,
  type Exercise,
  type CustomFood,
  type FavoriteFood,
  type FoodLog,
  type SavedFoodValue,
  type Settings,
  type Supplement,
  type SupplementLog,
  type WaterLog,
  type WaterPreset,
  type Weekday,
  type WeeklyPlan,
  type WeeklyPlanDay,
  type WorkoutEdit,
  type WorkoutSession,
  type WorkoutTemplate,
} from "./fitness-types";
import { currentBodyWeight, type CurrentWeight } from "./body-measurements";
import { customToExercise } from "./exercise-library";
import { SEED_EXERCISES, setCustomExerciseSource } from "./seed-exercises";
import * as storage from "./storage";
import { EMPTY_WEEKLY_PLAN } from "./weekly-plan";
import { clearActiveWorkoutDraft } from "./active-workout-draft";
import { ACTIVE_GYM_VISIT_KEY, clearAllGymData, GYM_VISITS_KEY } from "./gym-attendance";
import { clearPersonalProfile, PERSONAL_PROFILE_KEY, usePersonalProfile } from "./personal-profile";
import { dismissSaveStatus, saveOrRetry } from "./save-status";
import {
  clearWaterCelebrationFlag,
  maybeCelebrateWaterGoalCrossing,
  rearmWaterCelebration,
} from "./water-goal-events";
import { maybeCelebrateSupplementTaken } from "./supplement-events";
import { todayISO } from "./utils";
import { maybeCelebrateProteinGoalCrossing } from "./protein-goal-events";

/** Today's total ml for a date from a logs array (0 when none). */
function waterTotalForDate(logs: WaterLog[], date: string): number {
  return logs.find((log) => log.date === date)?.totalMl ?? 0;
}

/** Total logged protein (grams) for a date from a food-logs array (0 when none). */
function proteinTotalForDate(logs: FoodLog[], date: string): number {
  return logs.reduce(
    (sum, log) => (log.date === date ? sum + log.protein : sum),
    0,
  );
}

const EMPTY_WORKOUTS: WorkoutSession[] = [];
const EMPTY_FOODLOGS: FoodLog[] = [];
const EMPTY_TEMPLATES: WorkoutTemplate[] = [];
const EMPTY_SAVED_VALUES: Record<string, SavedFoodValue> = {};
const EMPTY_CUSTOM_FOODS: CustomFood[] = [];
const EMPTY_FAVORITES: Record<string, FavoriteFood> = {};
const EMPTY_WATER_LOGS: WaterLog[] = [];
const EMPTY_SUPPLEMENTS: Supplement[] = [];
const EMPTY_SUPPLEMENT_LOGS: SupplementLog[] = [];
const EMPTY_MEASUREMENTS: BodyMeasurement[] = [];
const EMPTY_EXERCISES: Exercise[] = [];
const EMPTY_NOTES: Record<string, string> = {};

let workoutsCache: WorkoutSession[] | null = null;
let foodLogsCache: FoodLog[] | null = null;
let settingsCache: Settings | null = null;
/** Changes the device refused. They stay on screen, and go along with the next save. */
let unsavedSettings: Partial<Settings> = {};
let templatesCache: WorkoutTemplate[] | null = null;
let weeklyPlanCache: WeeklyPlan | null = null;
let savedValuesCache: Record<string, SavedFoodValue> | null = null;
let customFoodsCache: CustomFood[] | null = null;
let favoritesCache: Record<string, FavoriteFood> | null = null;
let waterLogsCache: WaterLog[] | null = null;
let supplementsCache: Supplement[] | null = null;
let supplementLogsCache: SupplementLog[] | null = null;
let bodyMeasurementsCache: BodyMeasurement[] | null = null;
let customExercisesCache: Exercise[] | null = null;
let exerciseNotesCache: Record<string, string> | null = null;

const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

function invalidate(): void {
  workoutsCache = null;
  foodLogsCache = null;
  settingsCache = null;
  templatesCache = null;
  weeklyPlanCache = null;
  savedValuesCache = null;
  favoritesCache = null;
  customFoodsCache = null;
  waterLogsCache = null;
  supplementsCache = null;
  supplementLogsCache = null;
  bodyMeasurementsCache = null;
  customExercisesCache = null;
  exerciseNotesCache = null;
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  // Reflect changes made in other tabs.
  const onStorage = () => {
    invalidate();
    callback();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

/* ------------------------------ Snapshots ------------------------------ */

function workoutsSnapshot(): WorkoutSession[] {
  if (!workoutsCache) workoutsCache = storage.getWorkouts();
  return workoutsCache;
}

function foodLogsSnapshot(): FoodLog[] {
  if (!foodLogsCache) foodLogsCache = storage.getFoodLogs();
  return foodLogsCache;
}

function settingsSnapshot(): Settings {
  if (!settingsCache) settingsCache = { ...storage.getSettings(), ...unsavedSettings };
  return settingsCache;
}

function templatesSnapshot(): WorkoutTemplate[] {
  if (!templatesCache) templatesCache = storage.getWorkoutTemplates();
  return templatesCache;
}

function weeklyPlanSnapshot(): WeeklyPlan {
  if (!weeklyPlanCache) weeklyPlanCache = storage.getWeeklyPlan();
  return weeklyPlanCache;
}

function savedValuesSnapshot(): Record<string, SavedFoodValue> {
  if (!savedValuesCache) savedValuesCache = storage.getSavedFoodValues();
  return savedValuesCache;
}

function customFoodsSnapshot(): CustomFood[] {
  if (!customFoodsCache) customFoodsCache = storage.getCustomFoods();
  return customFoodsCache;
}

function favoritesSnapshot(): Record<string, FavoriteFood> {
  if (!favoritesCache) favoritesCache = storage.getFavoriteFoods();
  return favoritesCache;
}

function waterLogsSnapshot(): WaterLog[] {
  if (!waterLogsCache) waterLogsCache = storage.getWaterLogs();
  return waterLogsCache;
}

function supplementsSnapshot(): Supplement[] {
  if (!supplementsCache) supplementsCache = storage.getSupplements();
  return supplementsCache;
}

function supplementLogsSnapshot(): SupplementLog[] {
  if (!supplementLogsCache) supplementLogsCache = storage.getSupplementLogs();
  return supplementLogsCache;
}

function bodyMeasurementsSnapshot(): BodyMeasurement[] {
  if (!bodyMeasurementsCache) bodyMeasurementsCache = storage.getBodyMeasurements();
  return bodyMeasurementsCache;
}

function customExercisesSnapshot(): Exercise[] {
  if (!customExercisesCache) {
    customExercisesCache = storage.getCustomExercises().map(customToExercise);
  }
  return customExercisesCache;
}
setCustomExerciseSource(customExercisesSnapshot);

function exerciseNotesSnapshot(): Record<string, string> {
  if (!exerciseNotesCache) exerciseNotesCache = storage.getExerciseNotes();
  return exerciseNotesCache;
}

/* -------------------------------- Hooks -------------------------------- */

function useCustomExercises(): Exercise[] {
  return useSyncExternalStore(subscribe, customExercisesSnapshot, () => EMPTY_EXERCISES);
}

/** What can be picked: the user's own exercises, then the built-in library. */
export function useExerciseLibrary(): Exercise[] {
  const custom = useCustomExercises();
  return useMemo(() => [...custom.filter((e) => !e.archived), ...SEED_EXERCISES], [custom]);
}

/** Like `getExerciseById`, but safe while hydrating and updated on changes. */
export function useExercise(id: string): Exercise | undefined {
  const custom = useCustomExercises();
  return SEED_EXERCISES.find((e) => e.id === id) ?? custom.find((e) => e.id === id);
}

/** Exercise id → personal note. */
export function useExerciseNotes(): Record<string, string> {
  return useSyncExternalStore(subscribe, exerciseNotesSnapshot, () => EMPTY_NOTES);
}

export function useWorkouts(): WorkoutSession[] {
  return useSyncExternalStore(subscribe, workoutsSnapshot, () => EMPTY_WORKOUTS);
}

export function useFoodLogs(): FoodLog[] {
  return useSyncExternalStore(subscribe, foodLogsSnapshot, () => EMPTY_FOODLOGS);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, settingsSnapshot, () => DEFAULT_SETTINGS);
}

export function useWorkoutTemplates(): WorkoutTemplate[] {
  return useSyncExternalStore(subscribe, templatesSnapshot, () => EMPTY_TEMPLATES);
}

/** The recurring weekly training plan (empty until a day is set). */
export function useWeeklyPlan(): WeeklyPlan {
  return useSyncExternalStore(
    subscribe,
    weeklyPlanSnapshot,
    () => EMPTY_WEEKLY_PLAN,
  );
}

/** Map of `sourceFoodId` → the user's saved default nutrition values. */
export function useSavedFoodValues(): Record<string, SavedFoodValue> {
  return useSyncExternalStore(
    subscribe,
    savedValuesSnapshot,
    () => EMPTY_SAVED_VALUES,
  );
}

/** Map of `sourceFoodId` → the user's favorite-food records. */
export function useFavoriteFoods(): Record<string, FavoriteFood> {
  return useSyncExternalStore(subscribe, favoritesSnapshot, () => EMPTY_FAVORITES);
}

/** Foods the user added to the database, newest first. */
export function useCustomFoods(): CustomFood[] {
  return useSyncExternalStore(subscribe, customFoodsSnapshot, () => EMPTY_CUSTOM_FOODS);
}

/** All daily water logs, newest day first. */
export function useWaterLogs(): WaterLog[] {
  return useSyncExternalStore(subscribe, waterLogsSnapshot, () => EMPTY_WATER_LOGS);
}

/** The user's supplement catalogue (active + archived). */
export function useSupplements(): Supplement[] {
  return useSyncExternalStore(
    subscribe,
    supplementsSnapshot,
    () => EMPTY_SUPPLEMENTS,
  );
}

/** All date-based supplement "taken" logs. */
export function useSupplementLogs(): SupplementLog[] {
  return useSyncExternalStore(
    subscribe,
    supplementLogsSnapshot,
    () => EMPTY_SUPPLEMENT_LOGS,
  );
}

/** Dated body measurements, newest first. */
export function useBodyMeasurements(): BodyMeasurement[] {
  return useSyncExternalStore(subscribe, bodyMeasurementsSnapshot, () => EMPTY_MEASUREMENTS);
}

/** The current body weight, for every screen that shows one. Null when unknown. */
export function useCurrentBodyWeight(): CurrentWeight | null {
  return currentBodyWeight(useBodyMeasurements(), usePersonalProfile()?.weightKg);
}

/* ------------------------------ Mutations ------------------------------ */
// All of them return whether the change was stored; when it wasn't, nothing changed.
// Changes made with a single tap go through `saveOrRetry`, so the app-wide notice offers
// a retry. Forms keep their input open and show the failure themselves.

/** Add a finished workout, or replace the one with the same id. */
export function addWorkout(session: WorkoutSession): boolean {
  const saved = storage.saveWorkout(session);
  workoutsCache = null;
  notify();
  return saved;
}

/** Save changes to an existing workout. False when they could not be stored. */
export function updateWorkout(id: string, edit: WorkoutEdit): boolean {
  const saved = storage.updateWorkout(id, edit);
  workoutsCache = storage.getWorkouts();
  notify();
  return saved;
}

/** Create or edit a personal exercise. False when it could not be stored. */
export function saveCustomExercise(
  exercise: Omit<CustomExercise, "createdAt" | "archivedAt">,
): boolean {
  const before = storage.getCustomExercises().find((e) => e.id === exercise.id);
  const saved = storage.saveCustomExercise({
    ...exercise,
    createdAt: before?.createdAt ?? new Date().toISOString(),
  });
  customExercisesCache = null;
  notify();
  return saved;
}

/** Remove from the library; saved workouts and templates that use it keep it. */
export function removeCustomExercise(id: string): boolean {
  return saveOrRetry(`exercise:${id}`, () => {
    const saved = storage.removeCustomExercise(id);
    customExercisesCache = null;
    exerciseNotesCache = null;
    notify();
    return saved;
  });
}

/** Put a removed personal exercise back in the library. */
export function restoreCustomExercise(id: string): boolean {
  return saveOrRetry(`exercise:${id}`, () => {
    const exercise = storage.getCustomExercises().find((e) => e.id === id);
    const saved =
      !exercise || storage.saveCustomExercise({ ...exercise, archivedAt: undefined });
    customExercisesCache = null;
    notify();
    return saved;
  });
}

/** Save a personal note; an empty one is removed. False when it wasn't stored. */
export function saveExerciseNote(exerciseId: string, note: string): boolean {
  const saved = storage.saveExerciseNote(exerciseId, note);
  exerciseNotesCache = null;
  notify();
  return saved;
}

export function removeWorkout(id: string): boolean {
  return saveOrRetry(`workout:${id}`, () => {
    const saved = storage.deleteWorkout(id);
    workoutsCache = null;
    notify();
    return saved;
  });
}

export const addFoodLog = (log: FoodLog): boolean => addFoodLogs([log]);

/** Add or replace diary entries of one day, all of them or none. */
export function addFoodLogs(logs: FoodLog[]): boolean {
  if (logs.length === 0) return true;
  // Capture the pre-save protein total for this date so we can detect crossing into the
  // configured daily goal. Saving is an upsert, so this works for new logs and edits
  // alike (an edit's old value is already in prev).
  const date = logs[0].date;
  const prevProtein = proteinTotalForDate(storage.getFoodLogs(), date);
  const saved = storage.saveFoodLogs(logs);
  foodLogsCache = null;
  notify();

  // Filling in an earlier day isn't reaching today's goal.
  if (!saved || date !== todayISO()) return saved;

  // App-wide celebration when this food log crossed today's protein goal (fires
  // only on the below→at-or-above edge; see lib/protein-goal-events.ts).
  // Centralized here so every add surface — manual add, the food library, the
  // add-again / recent-food shortcut, and AI drafts saved through the normal
  // flow — triggers it identically. UX feedback only; no diet/medical claim.
  const goal = storage.getSettings().proteinGoal ?? 0;
  maybeCelebrateProteinGoalCrossing({
    date,
    prevProteinGrams: prevProtein,
    nextProteinGrams: proteinTotalForDate(foodLogsSnapshot(), date),
    goalGrams: goal,
  });
  return true;
}

export function removeFoodLog(id: string): boolean {
  return saveOrRetry(`food:${id}`, () => {
    const saved = storage.deleteFoodLog(id);
    foodLogsCache = null;
    notify();
    return saved;
  });
}

/** Undo a deletion: the same entry, in its place. Not a new one, so nothing is celebrated. */
export function restoreFoodLog(log: FoodLog, nextId?: string): boolean {
  return saveOrRetry(`food:${log.id}`, () => {
    const saved = storage.restoreFoodLog(log, nextId);
    foodLogsCache = null;
    notify();
    return saved;
  });
}

export function saveTemplate(template: WorkoutTemplate): boolean {
  const saved = storage.saveWorkoutTemplate(template);
  templatesCache = null;
  notify();
  return saved;
}

/** Assign a weekday in the recurring plan, or clear it with `null`. */
export function setWeeklyPlanDay(
  weekday: Weekday,
  day: WeeklyPlanDay | null,
): boolean {
  return saveOrRetry(`plan:${weekday}`, () => {
    const saved = storage.saveWeeklyPlanDay(weekday, day);
    weeklyPlanCache = null;
    notify();
    return saved;
  });
}

export function removeTemplate(id: string): boolean {
  return saveOrRetry(`template:${id}`, () => {
    const saved = storage.deleteWorkoutTemplate(id);
    weeklyPlanCache = null;
    templatesCache = null;
    notify();
    return saved;
  });
}

export function addTemplateFromSession(session: WorkoutSession): boolean {
  const template = storage.templateFromSession(session);
  return saveOrRetry(`template-from:${session.id}`, () => saveTemplate(template));
}

export function saveFoodValue(value: SavedFoodValue): boolean {
  return saveOrRetry(`food-value:${value.sourceFoodId}`, () => {
    const saved = storage.saveSavedFoodValue(value);
    savedValuesCache = null;
    notify();
    return saved;
  });
}

export function removeFoodValue(sourceFoodId: string): boolean {
  return saveOrRetry(`food-value:${sourceFoodId}`, () => {
    const saved = storage.deleteSavedFoodValue(sourceFoodId);
    savedValuesCache = null;
    notify();
    return saved;
  });
}

export function clearAllFoodValues(): boolean {
  return saveOrRetry("clear:food-values", () => {
    const saved = storage.clearSavedFoodValues();
    savedValuesCache = null;
    notify();
    return saved;
  });
}

/** Add or change a personal food. False when it could not be stored. */
export function saveCustomFood(food: Omit<CustomFood, "createdAt">): boolean {
  const before = storage.getCustomFoods().find((f) => f.id === food.id);
  const product = food.product ?? before?.product;
  const saved = storage.saveCustomFood({
    ...food,
    ...(product ? { product } : {}),
    createdAt: before?.createdAt ?? new Date().toISOString(),
  });
  customFoodsCache = null;
  notify();
  return saved;
}

export function removeCustomFood(id: string): boolean {
  return saveOrRetry(`custom-food:${id}`, () => {
    const saved = storage.deleteCustomFood(id);
    customFoodsCache = null;
    favoritesCache = null;
    notify();
    return saved;
  });
}

export function toggleFavoriteFood(sourceFoodId: string): boolean {
  return saveOrRetry(`favorite:${sourceFoodId}`, () => {
    const saved = storage.toggleFavoriteFood(sourceFoodId);
    favoritesCache = null;
    notify();
    return saved;
  });
}

export function clearAllFavoriteFoods(): boolean {
  return saveOrRetry("clear:favorites", () => {
    const saved = storage.clearFavoriteFoods();
    favoritesCache = null;
    notify();
    return saved;
  });
}

export function logWater(date: string, amountMl: number): boolean {
  return saveOrRetry(`water:${date}:${amountMl}`, () => {
    // Capture the pre-add total so we can detect crossing into the daily goal.
    const prevTotal = waterTotalForDate(storage.getWaterLogs(), date);
    const saved = storage.addWaterEntry(date, amountMl);
    waterLogsCache = null;
    notify();
    if (!saved) return false;

    // App-wide celebration when this drink crossed today's goal (fires once/day;
    // see lib/water-goal-events.ts). Centralized here so every add surface — the
    // detail screen, Today, any quick-add card — triggers it identically.
    maybeCelebrateWaterGoalCrossing({
      date,
      prevTotalMl: prevTotal,
      nextTotalMl: waterTotalForDate(waterLogsSnapshot(), date),
      goalMl: storage.getSettings().waterGoalMl ?? DEFAULT_WATER_GOAL_ML,
    });
    return true;
  });
}

export function removeWaterEntry(date: string, entryId: string): boolean {
  return saveOrRetry(`water-entry:${entryId}`, () => {
    const saved = storage.deleteWaterEntry(date, entryId);
    waterLogsCache = null;
    notify();
    if (!saved) return false;
    // Dropping back below the goal re-arms the celebration for that day.
    const goal = storage.getSettings().waterGoalMl ?? DEFAULT_WATER_GOAL_ML;
    if (waterTotalForDate(waterLogsSnapshot(), date) < goal) rearmWaterCelebration(date);
    return true;
  });
}

export function resetWaterDay(date: string): boolean {
  return saveOrRetry(`water-reset:${date}`, () => {
    const saved = storage.resetWaterDay(date);
    waterLogsCache = null;
    notify();
    // A reset clears the day, so reaching the goal again should celebrate again.
    if (saved) rearmWaterCelebration(date);
    return saved;
  });
}

function storeSettings(patch: Partial<Settings>): boolean {
  const saved = storage.saveSettings({
    ...storage.getSettings(),
    ...unsavedSettings,
    ...patch,
  });
  if (saved) unsavedSettings = {};
  settingsCache = null;
  notify();
  return saved;
}

/** Persist a new set of water presets (stored inside settings). */
export function saveWaterPresets(presets: WaterPreset[]): boolean {
  return storeSettings({ waterPresets: presets });
}

/** Restore the default water presets. */
export function resetWaterPresets(): boolean {
  return saveWaterPresets([...DEFAULT_WATER_PRESETS]);
}

export function saveSupplement(supplement: Supplement): boolean {
  const saved = storage.saveSupplement(supplement);
  supplementsCache = null;
  notify();
  return saved;
}

export function removeSupplement(id: string): boolean {
  return saveOrRetry(`supplement:${id}`, () => {
    const saved = storage.deleteSupplement(id);
    supplementsCache = null;
    supplementLogsCache = null;
    notify();
    return saved;
  });
}

export function toggleSupplementTaken(supplementId: string, date: string): boolean {
  return saveOrRetry(`supplement:${supplementId}:${date}`, () => {
    // Capture the pre-toggle state so we can detect the not-taken → taken edge.
    const wasTaken = storage.isSupplementTaken(supplementId, date);
    const saved = storage.toggleSupplementTaken(supplementId, date);
    supplementLogsCache = null;
    notify();
    if (!saved) return false;

    // App-wide success celebration when this tap marked the supplement as taken
    // today (fires only on the false→true edge; see lib/supplement-events.ts).
    // Centralized here so every surface — Today's card, the Supplements screen,
    // any quick-action — triggers it identically. UX feedback only; no medical
    // claim, dosage, or recommendation.
    const isTaken = storage.isSupplementTaken(supplementId, date);
    const supplementName =
      supplementsSnapshot().find((s) => s.id === supplementId)?.name ?? "";
    maybeCelebrateSupplementTaken({ wasTaken, isTaken, supplementName });
    return true;
  });
}

/** Change a measurement, or add one (`id` null) to a day. False when it wasn't stored. */
export function saveBodyMeasurement(id: string | null, date: string, values: BodyValues): boolean {
  const saved = storage.saveBodyMeasurement(id, date, values);
  bodyMeasurementsCache = null;
  notify();
  return saved;
}

export function removeBodyMeasurement(id: string): boolean {
  return saveOrRetry(`body:${id}`, () => {
    const saved = storage.deleteBodyMeasurement(id);
    bodyMeasurementsCache = null;
    notify();
    return saved;
  });
}

export function clearAllSupplements(): boolean {
  return saveOrRetry("clear:supplements", () => {
    const saved = storage.clearSupplements();
    supplementsCache = null;
    notify();
    return saved;
  });
}

export function clearAllSupplementLogs(): boolean {
  return saveOrRetry("clear:supplement-logs", () => {
    const saved = storage.clearSupplementLogs();
    supplementLogsCache = null;
    notify();
    return saved;
  });
}

/** Change some settings. If they can't be stored they stay in effect, to be retried. */
export function updateSettings(patch: Partial<Settings>): boolean {
  unsavedSettings = { ...unsavedSettings, ...patch };
  return saveOrRetry("settings", () => storeSettings({}));
}

/** After a restore: nothing from before it may be saved over the restored data. */
export function refreshAfterRestore(): void {
  unsavedSettings = {};
  dismissSaveStatus();
  invalidate();
  notify();
}

export function resetAll(): boolean {
  return saveOrRetry("reset", () => {
    // Gym attendance and the training profile live in their own modules and keys
    // (outside STORAGE_KEYS); "reset all data" removes them too.
    const erased = storage.resetAllData([
      GYM_VISITS_KEY,
      ACTIVE_GYM_VISIT_KEY,
      PERSONAL_PROFILE_KEY,
    ]);
    if (!erased) return false;
    unsavedSettings = {};
    // Nothing is left to clear; these let their own screens know.
    clearActiveWorkoutDraft();
    clearAllGymData();
    clearPersonalProfile();
    // The water-celebration flag is isolated bookkeeping (not data / not backed
    // up); clear it so a fresh start can celebrate again the same day.
    clearWaterCelebrationFlag();
    dismissSaveStatus();
    invalidate();
    notify();
    return true;
  });
}
