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
import { customToExercise } from "./exercise-library";
import { SEED_EXERCISES, setCustomExerciseSource } from "./seed-exercises";
import * as storage from "./storage";
import { EMPTY_WEEKLY_PLAN, WEEKDAYS } from "./weekly-plan";
import { clearAllGymData } from "./gym-attendance";
import { clearPersonalProfile } from "./personal-profile";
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
const EMPTY_EXERCISES: Exercise[] = [];
const EMPTY_NOTES: Record<string, string> = {};

let workoutsCache: WorkoutSession[] | null = null;
let foodLogsCache: FoodLog[] | null = null;
let settingsCache: Settings | null = null;
let templatesCache: WorkoutTemplate[] | null = null;
let weeklyPlanCache: WeeklyPlan | null = null;
let savedValuesCache: Record<string, SavedFoodValue> | null = null;
let customFoodsCache: CustomFood[] | null = null;
let favoritesCache: Record<string, FavoriteFood> | null = null;
let waterLogsCache: WaterLog[] | null = null;
let supplementsCache: Supplement[] | null = null;
let supplementLogsCache: SupplementLog[] | null = null;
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
  if (!settingsCache) settingsCache = storage.getSettings();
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

/* ------------------------------ Mutations ------------------------------ */

export function addWorkout(session: WorkoutSession): void {
  storage.saveWorkout(session);
  workoutsCache = storage.getWorkouts();
  notify();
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
export function removeCustomExercise(id: string): void {
  storage.removeCustomExercise(id);
  customExercisesCache = null;
  exerciseNotesCache = null;
  notify();
}

/** Put a removed personal exercise back in the library. */
export function restoreCustomExercise(id: string): void {
  const exercise = storage.getCustomExercises().find((e) => e.id === id);
  if (exercise) storage.saveCustomExercise({ ...exercise, archivedAt: undefined });
  customExercisesCache = null;
  notify();
}

/** Save a personal note; an empty one is removed. False when it wasn't stored. */
export function saveExerciseNote(exerciseId: string, note: string): boolean {
  const saved = storage.saveExerciseNote(exerciseId, note);
  exerciseNotesCache = null;
  notify();
  return saved;
}

export function removeWorkout(id: string): void {
  storage.deleteWorkout(id);
  workoutsCache = storage.getWorkouts();
  notify();
}

export function addFoodLog(log: FoodLog): void {
  // Capture the pre-save protein total for this log's date so we can detect
  // crossing into the configured daily goal. `saveFoodLog` is an upsert, so this
  // works for new logs and edits alike (an edit's old value is already in prev).
  const date = log.date;
  const prevProtein = proteinTotalForDate(storage.getFoodLogs(), date);
  storage.saveFoodLog(log);
  foodLogsCache = storage.getFoodLogs();
  notify();

  // Filling in an earlier day isn't reaching today's goal.
  if (date !== todayISO()) return;

  // App-wide celebration when this food log crossed today's protein goal (fires
  // only on the below→at-or-above edge; see lib/protein-goal-events.ts).
  // Centralized here so every add surface — manual add, the food library, the
  // add-again / recent-food shortcut, and AI drafts saved through the normal
  // flow — triggers it identically. UX feedback only; no diet/medical claim.
  const goal = storage.getSettings().proteinGoal ?? 0;
  const nextProtein = proteinTotalForDate(foodLogsCache, date);
  maybeCelebrateProteinGoalCrossing({
    date,
    prevProteinGrams: prevProtein,
    nextProteinGrams: nextProtein,
    goalGrams: goal,
  });
}

export function removeFoodLog(id: string): void {
  storage.deleteFoodLog(id);
  foodLogsCache = storage.getFoodLogs();
  notify();
}

export function saveTemplate(template: WorkoutTemplate): void {
  storage.saveWorkoutTemplate(template);
  templatesCache = storage.getWorkoutTemplates();
  notify();
}

/** Assign a weekday in the recurring plan, or clear it with `null`. */
export function setWeeklyPlanDay(
  weekday: Weekday,
  day: WeeklyPlanDay | null,
): void {
  weeklyPlanCache = storage.saveWeeklyPlanDay(weekday, day);
  notify();
}

export function removeTemplate(id: string): void {
  // Planned days outlive their template; leave them its latest name.
  const title = storage.getWorkoutTemplates().find((t) => t.id === id)?.title;
  const { days } = storage.getWeeklyPlan();
  for (const weekday of WEEKDAYS) {
    const day = days[weekday];
    if (title && day?.type === "workout" && day.templateId === id) {
      weeklyPlanCache = storage.saveWeeklyPlanDay(weekday, { ...day, title });
    }
  }
  storage.deleteWorkoutTemplate(id);
  templatesCache = storage.getWorkoutTemplates();
  notify();
}

export function addTemplateFromSession(session: WorkoutSession): WorkoutTemplate {
  const template = storage.templateFromSession(session);
  storage.saveWorkoutTemplate(template);
  templatesCache = storage.getWorkoutTemplates();
  notify();
  return template;
}

export function saveFoodValue(value: SavedFoodValue): void {
  storage.saveSavedFoodValue(value);
  savedValuesCache = storage.getSavedFoodValues();
  notify();
}

export function removeFoodValue(sourceFoodId: string): void {
  storage.deleteSavedFoodValue(sourceFoodId);
  savedValuesCache = storage.getSavedFoodValues();
  notify();
}

export function clearAllFoodValues(): void {
  storage.clearSavedFoodValues();
  savedValuesCache = storage.getSavedFoodValues();
  notify();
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

export function removeCustomFood(id: string): void {
  storage.deleteCustomFood(id);
  customFoodsCache = null;
  favoritesCache = null;
  notify();
}

export function toggleFavoriteFood(sourceFoodId: string): void {
  storage.toggleFavoriteFood(sourceFoodId);
  favoritesCache = storage.getFavoriteFoods();
  notify();
}

export function clearAllFavoriteFoods(): void {
  storage.clearFavoriteFoods();
  favoritesCache = storage.getFavoriteFoods();
  notify();
}

export function logWater(date: string, amountMl: number): void {
  // Capture the pre-add total so we can detect crossing into the daily goal.
  const prevTotal = waterTotalForDate(storage.getWaterLogs(), date);
  storage.addWaterEntry(date, amountMl);
  waterLogsCache = storage.getWaterLogs();
  notify();

  // App-wide celebration when this drink crossed today's goal (fires once/day;
  // see lib/water-goal-events.ts). Centralized here so every add surface — the
  // detail screen, Today, any quick-add card — triggers it identically.
  const goal = storage.getSettings().waterGoalMl ?? DEFAULT_WATER_GOAL_ML;
  const nextTotal = waterTotalForDate(waterLogsCache, date);
  maybeCelebrateWaterGoalCrossing({
    date,
    prevTotalMl: prevTotal,
    nextTotalMl: nextTotal,
    goalMl: goal,
  });
}

export function removeWaterEntry(date: string, entryId: string): void {
  storage.deleteWaterEntry(date, entryId);
  waterLogsCache = storage.getWaterLogs();
  notify();
  // Dropping back below the goal re-arms the celebration for that day.
  const goal = storage.getSettings().waterGoalMl ?? DEFAULT_WATER_GOAL_ML;
  if (waterTotalForDate(waterLogsCache, date) < goal) rearmWaterCelebration(date);
}

export function resetWaterDay(date: string): void {
  storage.resetWaterDay(date);
  waterLogsCache = storage.getWaterLogs();
  notify();
  // A reset clears the day, so reaching the goal again should celebrate again.
  rearmWaterCelebration(date);
}

/** Persist a new set of water presets (stored inside settings). */
export function saveWaterPresets(presets: WaterPreset[]): void {
  storage.saveWaterPresets(presets);
  settingsCache = storage.getSettings();
  notify();
}

/** Restore the default water presets. */
export function resetWaterPresets(): void {
  saveWaterPresets([...DEFAULT_WATER_PRESETS]);
}

export function saveSupplement(supplement: Supplement): void {
  storage.saveSupplement(supplement);
  supplementsCache = storage.getSupplements();
  notify();
}

export function removeSupplement(id: string): void {
  storage.deleteSupplement(id);
  supplementsCache = storage.getSupplements();
  supplementLogsCache = storage.getSupplementLogs();
  notify();
}

export function toggleSupplementTaken(supplementId: string, date: string): void {
  // Capture the pre-toggle state so we can detect the not-taken → taken edge.
  const wasTaken = storage.isSupplementTaken(supplementId, date);
  storage.toggleSupplementTaken(supplementId, date);
  supplementLogsCache = storage.getSupplementLogs();
  notify();

  // App-wide success celebration when this tap marked the supplement as taken
  // today (fires only on the false→true edge; see lib/supplement-events.ts).
  // Centralized here so every surface — Today's card, the Supplements screen,
  // any quick-action — triggers it identically. UX feedback only; no medical
  // claim, dosage, or recommendation.
  const isTaken = storage.isSupplementTaken(supplementId, date);
  const supplementName =
    (supplementsCache ?? storage.getSupplements()).find(
      (s) => s.id === supplementId,
    )?.name ?? "";
  maybeCelebrateSupplementTaken({ wasTaken, isTaken, supplementName });
}

export function clearAllSupplements(): void {
  storage.clearSupplements();
  supplementsCache = storage.getSupplements();
  notify();
}

export function clearAllSupplementLogs(): void {
  storage.clearSupplementLogs();
  supplementLogsCache = storage.getSupplementLogs();
  notify();
}

export function updateSettings(settings: Settings): void {
  storage.saveSettings(settings);
  settingsCache = settings;
  notify();
}

export function resetAll(): void {
  storage.resetAllData();
  // Gym attendance lives in its own module/keys (outside STORAGE_KEYS), so clear
  // it explicitly here — "reset all data" should remove gym visits too.
  clearAllGymData();
  // The personal training profile is likewise its own module/key (outside
  // STORAGE_KEYS) — "reset all data" should remove it as well.
  clearPersonalProfile();
  // The water-celebration flag is isolated bookkeeping (not data / not backed
  // up); clear it so a fresh start can celebrate again the same day.
  clearWaterCelebrationFlag();
  invalidate();
  notify();
}
