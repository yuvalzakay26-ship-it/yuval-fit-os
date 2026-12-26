// Core domain types for Yuval Fit OS.
// Internal naming is English; UI strings may be Hebrew.

export type MuscleGroup =
  | "back"
  | "chest"
  | "shoulders"
  | "legs"
  | "glutes"
  | "biceps"
  | "triceps"
  | "core";

export type Equipment =
  | "barbell"
  | "dumbbell"
  | "machine"
  | "cable"
  | "bodyweight"
  | "kettlebell";

export type Difficulty = "beginner" | "intermediate" | "advanced";

/**
 * Optional external demonstration video for an exercise (Phase 3.22).
 * We only link out to YouTube — videos are never embedded, hosted, or
 * downloaded. The primary source is a single channel (ScottHermanFitness)
 * for consistency; a small set of approved channels acts as fallback.
 * See `docs/EXERCISE_VIDEO_LINKS.md` for the source policy.
 */
export interface ExerciseVideo {
  provider: "youtube";
  /** Stable YouTube watch URL (https://www.youtube.com/watch?v=...). */
  url: string;
  /** The video title, used as accessible context for the link. */
  title: string;
  /** Uploading channel, e.g. "ScottHermanFitness". */
  channelName: string;
  /** "primary" = preferred channel; "fallback" = approved alternative. */
  source: "primary" | "fallback";
  language: "en" | "he" | "other";
  /** Date the link was manually verified (YYYY-MM-DD). */
  verifiedAt: string;
}

export interface Exercise {
  id: string;
  nameEn: string;
  nameHe: string;
  muscleGroup: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  equipment: Equipment;
  difficulty: Difficulty;
  /** Stable key used to map to a local image/SVG/video later. */
  imageKey: string;
  /**
   * Public path to a real exercise image, e.g. `/exercises/back/lat-pulldown.png`.
   * When absent (or the file fails to load), the UI falls back to the gradient
   * placeholder. See `public/exercises/README.md` for naming conventions.
   */
  imagePath?: string;
  /** Optional video URL reserved for a future phase. */
  videoUrl?: string;
  /**
   * Optional verified external demonstration video. Present only on exercises
   * with a manually confirmed match; absent otherwise (no placeholders).
   */
  video?: ExerciseVideo;
  instructions: string[];
  notes?: string;
  /** A personal exercise (see `CustomExercise`). */
  custom?: boolean;
  /** Removed from the library, but still named by saved workouts or templates. */
  archived?: boolean;
}

/** A personal exercise as stored. Its notes are its entry in the exercise notes. */
export interface CustomExercise {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  equipment: Equipment;
  /** Small `data:image/…` URL (see `lib/exercise-photo.ts`). */
  image?: string;
  createdAt: string;
  archivedAt?: string;
}

export interface SetEntry {
  setNumber: number;
  weightKg: number;
  reps: number;
  completed: boolean;
  note?: string;
}

export interface WorkoutExerciseEntry {
  exerciseId: string;
  sets: SetEntry[];
}

export interface WorkoutSession {
  id: string;
  /** ISO date string (YYYY-MM-DD). */
  date: string;
  title: string;
  muscleGroups: MuscleGroup[];
  exercises: WorkoutExerciseEntry[];
  /**
   * Template the session was started from, used to match it to the weekly plan.
   * Absent on free workouts and on sessions saved before the plan existed. The
   * template itself may since have been renamed or deleted.
   */
  templateId?: string;
  /** Start to finish. Absent when unknown, as on sessions saved before it was kept. */
  durationMs?: number;
}

/** What can be changed in a saved workout. */
export type WorkoutEdit = Pick<WorkoutSession, "title" | "date" | "exercises">;

export interface WorkoutTemplate {
  id: string;
  title: string;
  muscleGroups: MuscleGroup[];
  exerciseIds: string[];
  /** Sets pre-created per exercise when starting from the template. */
  defaultSetCount?: number;
  notes?: string;
  /** Full ISO timestamp. */
  createdAt: string;
  updatedAt?: string;
}

/** Day of week as in `Date.getDay()`: 0 = Sunday … 6 = Saturday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** `title` is the last known template name, shown if the template is deleted. */
export type WeeklyPlanDay =
  | { type: "workout"; templateId: string; title: string }
  | { type: "rest" };

/** The single recurring weekly plan. A missing day is unplanned. */
export interface WeeklyPlan {
  version: 1;
  days: Partial<Record<Weekday, WeeklyPlanDay>>;
}

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

export interface FoodLog {
  id: string;
  /** ISO date string (YYYY-MM-DD). */
  date: string;
  mealType: MealType;
  foodName: string;
  quantityText: string;
  calories?: number;
  protein: number;
  carbs: number;
  fat: number;
  notes?: string;
  /**
   * Optional publicRoute to a food image, e.g. `/food/breakfast/shakshuka.webp`,
   * set when the log was created from the visual food library. Existing logs
   * predate this field and are unaffected. See `lib/food-library.ts`.
   */
  imagePath?: string;
  /** Optional food-library category id (see `FoodCategory`). */
  category?: string;
  /** Id of the source `FoodLibraryItem`, when added from the library. */
  sourceFoodId?: string;
  /** FDC id of the reference record the values came from; absent when the user entered them. */
  referenceId?: number;
  /** Built-in foods: grams in one of the quantity's unit, as it was when logged. */
  unitSize?: number;
}

/**
 * A user's personal default nutrition values for one food-library item, keyed by
 * `sourceFoodId`. These are NOT official nutrition facts and are never inferred —
 * they are simply the exact quantity + macros the user last chose to remember for
 * that food, so the add form can prefill them next time. See `lib/saved-values`
 * usage in `storage.ts` and `docs/NUTRITION_SAVED_VALUES.md`.
 */
export interface SavedFoodValue {
  sourceFoodId: string;
  foodName: string;
  imagePath?: string;
  category?: string;
  quantity: string;
  protein: number;
  carbs: number;
  fat: number;
  calories: number;
  /** Grams in one serving, slice, etc., when the user entered them. */
  unitGrams?: Partial<
    Record<
      "unit" | "slice" | "cup" | "tablespoon" | "teaspoon" | "serving" | "package",
      number
    >
  >;
  /** Set when the values are the reference record's own (its FDC id), not the user's. */
  referenceId?: number;
  /** Full ISO timestamp of the last save. */
  updatedAt: string;
}

/** Where a food saved from a barcode came from. */
export interface ProductInfo {
  /** EAN-13 or EAN-8. */
  barcode: string;
  /** "user" when it was entered from the label. */
  source: "openfoodfacts" | "user";
  /** The user changed or completed the data of the source. */
  corrected?: true;
}

/** A food the user added to the database, with its values for `quantity`. */
export interface CustomFood {
  id: string;
  name: string;
  /** What the values are for, e.g. "100 גרם"; or "100 מ״ל". */
  quantity: string;
  /** Undefined when not entered. */
  calories?: number;
  protein: number;
  carbs: number;
  fat: number;
  /** In ml instead of grams when `quantity` is in ml. */
  unitGrams?: SavedFoodValue["unitGrams"];
  createdAt: string;
  /** Foods with a barcode. They are stored apart from the other personal foods. */
  product?: ProductInfo;
}

/**
 * A food-library item the user marked as a favorite for quick access, keyed by
 * `sourceFoodId`. This is favorite *identity* only — it carries no nutrition
 * values and never infers macros. See `docs/NUTRITION_FAVORITES.md`.
 */
export interface FavoriteFood {
  sourceFoodId: string;
  /** Full ISO timestamp of when it was favorited. */
  addedAt: string;
}

/** A single drink logged during a day. */
export interface WaterEntry {
  id: string;
  amountMl: number;
  /** Full ISO timestamp of when it was logged. */
  createdAt: string;
}

/**
 * A day's hydration record, keyed by local ISO date. `totalMl` is always the
 * sum of `entries` — it is recomputed on every mutation so it can never drift.
 * Days never roll over: today's total derives from today's date only, and past
 * days stay stored for future history. See `docs/WATER_TRACKING.md`.
 */
export interface WaterLog {
  /** ISO date string (YYYY-MM-DD). */
  date: string;
  totalMl: number;
  entries: WaterEntry[];
}

/**
 * Icon identity for a water preset. Maps to an SVG in `components/ui/icons.tsx`
 * via `WATER_PRESET_ICONS` (`components/water/water-presets.ts`).
 */
export type WaterPresetIcon = "cup" | "bottle" | "sport-bottle" | "large-bottle" | "drop";

/**
 * A user-customizable quick-add shortcut for water (Phase 3.26). Tapping a preset
 * logs a normal `WaterEntry` of `amountMl` — presets are pure UI sugar over the
 * existing water log, so history stays fully backward-compatible. Presets are a
 * user preference and live inside `Settings.waterPresets` (not a new storage
 * key). See `docs/WATER_PRESETS.md`.
 */
export interface WaterPreset {
  id: string;
  /** Hebrew label shown on the chip, e.g. "כוס", "בקבוק". */
  label: string;
  /** Amount logged when the preset is tapped (positive, ≤ MAX_WATER_PRESET_ML). */
  amountMl: number;
  icon: WaterPresetIcon;
  /** True for the seeded defaults; informational only. */
  isDefault?: boolean;
}

/** Smallest / largest allowed amount for a single water preset (ml). */
export const MIN_WATER_PRESET_ML = 1;
export const MAX_WATER_PRESET_ML = 3000;

/**
 * Seeded default presets. Existing users with no `waterPresets` field fall back
 * to these (never overwriting a user-customized set). The first three are the
 * "most useful" set surfaced on the compact Today / Nutrition card.
 */
export const DEFAULT_WATER_PRESETS: WaterPreset[] = [
  { id: "preset-cup", label: "כוס", amountMl: 250, icon: "cup", isDefault: true },
  { id: "preset-bottle", label: "בקבוק", amountMl: 500, icon: "bottle", isDefault: true },
  { id: "preset-my-bottle", label: "הבקבוק שלי", amountMl: 750, icon: "sport-bottle", isDefault: true },
  { id: "preset-large", label: "בקבוק גדול", amountMl: 1500, icon: "large-bottle", isDefault: true },
];

/* ----------------------------- Supplements ---------------------------- */
// Personal supplement/medication tracking. This is a tracking tool ONLY: the app
// never recommends supplements, never suggests dosages, and carries no medical
// advice. The user records items they have already decided to track. All
// strings are neutral and safety-first. localStorage-only. See
// `docs/SUPPLEMENTS_TRACKER.md`.

/** Neutral, non-judgemental categories — no "natural/unnatural", no drug framing. */
export type SupplementCategory =
  | "vitamin"
  | "mineral"
  | "protein"
  | "performance"
  | "general-health"
  | "doctor-recommended"
  | "other";

/** Optional time-of-day tags for when the user takes an item. */
export type SupplementTiming =
  | "morning"
  | "noon"
  | "evening"
  | "pre-workout"
  | "post-workout"
  | "other";

export interface SupplementSchedule {
  frequency: "daily" | "weekly" | "custom";
  /** When in the day the user plans to take it (display/grouping only). */
  timesOfDay?: SupplementTiming[];
  notes?: string;
}

export interface Supplement {
  id: string;
  name: string;
  category: SupplementCategory;
  /** Free text typed by the user only — never generated or suggested. */
  dosageText?: string;
  schedule?: SupplementSchedule;
  /** Inactive items are archived: kept (with history) but out of the daily list. */
  isActive: boolean;
  /** Full ISO timestamp. */
  createdAt: string;
  updatedAt?: string;
}

/**
 * A single "taken" mark for one supplement on one day. Date-based: today reads
 * today's date only, tomorrow starts fresh, and past marks stay stored for
 * future history. There is at most one log per (supplementId, date).
 */
export interface SupplementLog {
  id: string;
  supplementId: string;
  /** ISO date string (YYYY-MM-DD). */
  date: string;
  /** Full ISO timestamp of when it was marked taken. */
  takenAt: string;
}

/* ------------------------- Body measurements ------------------------ */

export type BodyMetric = "weightKg" | "waistCm" | "chestCm" | "armsCm" | "thighsCm";

/** A value that wasn't measured is absent, which isn't 0. */
export type BodyValues = Partial<Record<BodyMetric, number>>;

/** What was measured on one day. The app keeps one per day. */
export interface BodyMeasurement extends BodyValues {
  id: string;
  /** Local date (YYYY-MM-DD). */
  date: string;
  createdAt: string;
}

/**
 * Appearance modes. The app supports exactly two — the user is in full control.
 * A previous "system" mode was removed in Phase 3.xx; any legacy stored value is
 * sanitized to "light" on read (see `sanitizeTheme` in `lib/storage.ts`).
 */
export type ThemePreference = "light" | "dark";

export interface Settings {
  theme: ThemePreference;
  proteinGoal?: number;
  calorieGoal?: number;
  weightUnit: "kg";
  /**
   * Input of the protein goal calculator only. Never a measurement or the current body
   * weight, which is `useCurrentBodyWeight`.
   */
  bodyWeightKg?: number;
  /** Selected activity level id from `lib/protein.ts`. */
  proteinActivityLevel?: string;
  /**
   * Daily water goal in millilitres. A personal preference, not a medical
   * recommendation — the user can edit it freely (see `docs/WATER_TRACKING.md`).
   */
  waterGoalMl?: number;
  /**
   * Personal water quick-add presets (Phase 3.26). When absent or empty, the app
   * falls back to `DEFAULT_WATER_PRESETS` — so existing users get the defaults
   * safely and a customized set is never silently overwritten. See
   * `docs/WATER_PRESETS.md`.
   */
  waterPresets?: WaterPreset[];
  /**
   * Rest between sets (see `lib/rest-timer.ts`). Absent = 90 s. Rest
   * always starts on its own; an `autoStart` stored by older versions is ignored.
   * The end-of-rest sound and vibration are on unless set to false.
   */
  restTimer?: {
    seconds: number;
    sound?: boolean;
    vibrate?: boolean;
  };
  /** Keep the screen on during a workout, where supported. Absent = off. */
  keepScreenAwake?: boolean;
}

/** Default daily water goal (ml). A neutral starting point, not medical advice. */
export const DEFAULT_WATER_GOAL_ML = 2500;

export const DEFAULT_SETTINGS: Settings = {
  theme: "light",
  proteinGoal: 150,
  calorieGoal: 2200,
  weightUnit: "kg",
  waterGoalMl: DEFAULT_WATER_GOAL_ML,
};
