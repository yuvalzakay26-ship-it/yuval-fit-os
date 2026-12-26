// What each part of a backup must hold for the app to work with it. Checks the fields the
// app relies on and ignores unknown ones, so backups from every version stay valid.
//
// Foods, exercises, gym visits, the plan, notes and the profile are read entry by entry
// and tolerate a bad one, so for those only the overall shape matters.

import { isRecord } from "./local-store";

type Check = (value: unknown) => boolean;

const text: Check = (v) => typeof v === "string";
const amount: Check = (v) => typeof v === "number" && Number.isFinite(v);
const measure: Check = (v) => amount(v) && Number(v) > 0;
const flag: Check = (v) => typeof v === "boolean";
const optional = (check: Check): Check => (v) => v === undefined || v === null || check(v);
const listOf = (check: Check): Check => (v) => Array.isArray(v) && v.every(check);
const recordOf = (check: Check): Check => (v) => isRecord(v) && Object.values(v).every(check);
const shape =
  (fields: Record<string, Check>): Check =>
  (v) =>
    isRecord(v) && Object.entries(fields).every(([name, check]) => check(v[name]));

/** A real calendar date, YYYY-MM-DD. */
const day: Check = (v) => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const date = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(v);
};

const exerciseEntries = listOf(
  shape({
    exerciseId: text,
    sets: listOf(shape({ weightKg: amount, reps: amount, completed: optional(flag) })),
  }),
);

/** By `BackupModule.field`. */
const CHECKS: Record<string, Check> = {
  settings: shape({
    proteinGoal: optional(amount),
    calorieGoal: optional(amount),
    waterGoalMl: optional(amount),
    bodyWeightKg: optional(amount),
    waterPresets: optional(listOf(shape({ id: text, label: text, amountMl: amount }))),
    restTimer: optional(isRecord),
  }),
  workouts: listOf(
    shape({
      id: text,
      date: day,
      title: text,
      muscleGroups: listOf(text),
      exercises: exerciseEntries,
      durationMs: optional(amount),
    }),
  ),
  workoutTemplates: listOf(
    shape({
      id: text,
      title: text,
      muscleGroups: listOf(text),
      exerciseIds: listOf(text),
      defaultSetCount: optional(amount),
    }),
  ),
  weeklyPlan: isRecord,
  customExercises: Array.isArray,
  exerciseNotes: isRecord,
  nutritionLogs: listOf(
    shape({
      id: text,
      date: day,
      mealType: text,
      foodName: text,
      quantityText: text,
      calories: optional(amount),
      protein: amount,
      carbs: amount,
      fat: amount,
    }),
  ),
  savedFoodValues: recordOf(
    shape({ quantity: text, protein: amount, carbs: amount, fat: amount }),
  ),
  favoriteFoods: recordOf(isRecord),
  customFoods: Array.isArray,
  barcodeProducts: Array.isArray,
  waterLogs: listOf(
    shape({
      date: day,
      totalMl: amount,
      entries: listOf(shape({ id: text, amountMl: amount })),
    }),
  ),
  supplements: listOf(
    shape({
      id: text,
      name: text,
      category: text,
      isActive: flag,
      schedule: optional(shape({ timesOfDay: optional(listOf(text)) })),
    }),
  ),
  supplementLogs: listOf(shape({ supplementId: text, date: day })),
  bodyMeasurements: listOf(
    shape({
      id: text,
      date: day,
      weightKg: optional(measure),
      waistCm: optional(measure),
      chestCm: optional(measure),
      armsCm: optional(measure),
      thighsCm: optional(measure),
    }),
  ),
  gymVisits: Array.isArray,
  activeGymVisit: shape({ id: text, startedAt: text }),
  activeWorkoutDraft: shape({ title: text, updatedAt: text, entries: exerciseEntries }),
  personalProfile: isRecord,
};

/** The field of the first module that can't be used, or null when all of them can. */
export function malformedModule(data: Record<string, unknown>): string | null {
  for (const [field, check] of Object.entries(CHECKS)) {
    const value = data[field];
    // Absent leaves the device's data alone; null clears it.
    if (value !== undefined && value !== null && !check(value)) return field;
  }
  return null;
}
