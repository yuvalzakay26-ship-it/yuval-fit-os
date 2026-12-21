// Personal exercises and everything that works on the library as a list. Pure
// functions; storage lives in `lib/storage.ts`. See docs/EXERCISE_MANAGEMENT.md.

import type {
  CustomExercise,
  Exercise,
  MuscleGroup,
  SetEntry,
  WorkoutExerciseEntry,
} from "./fitness-types";
import { EQUIPMENT_LABELS, MUSCLE_GROUP_LABELS } from "./seed-exercises";

export const MAX_EXERCISE_NAME = 60;
export const MAX_EXERCISE_NOTE = 300;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isMuscle = (value: unknown): value is MuscleGroup =>
  typeof value === "string" && Object.hasOwn(MUSCLE_GROUP_LABELS, value);

/** Stored or restored personal exercises, without entries the app can't show. */
export function sanitizeCustomExercises(value: unknown): CustomExercise[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((raw): CustomExercise[] => {
    if (!isRecord(raw)) return [];
    const { id, name, muscleGroup, secondaryMuscles, equipment, image, archivedAt } = raw;
    if (typeof id !== "string" || !id || seen.has(id)) return [];
    if (typeof name !== "string" || !name.trim() || !isMuscle(muscleGroup)) return [];
    if (typeof equipment !== "string" || !Object.hasOwn(EQUIPMENT_LABELS, equipment)) return [];
    seen.add(id);
    return [
      {
        id,
        name,
        muscleGroup,
        secondaryMuscles: Array.isArray(secondaryMuscles)
          ? [...new Set(secondaryMuscles.filter(isMuscle))].filter((m) => m !== muscleGroup)
          : [],
        equipment: equipment as Exercise["equipment"],
        ...(typeof image === "string" && image.startsWith("data:image/") ? { image } : {}),
        createdAt: typeof raw.createdAt === "string" ? raw.createdAt : "",
        ...(typeof archivedAt === "string" ? { archivedAt } : {}),
      },
    ];
  });
}

/** A personal exercise in the shape the rest of the app uses. */
export function customToExercise(custom: CustomExercise): Exercise {
  return {
    id: custom.id,
    nameHe: custom.name,
    nameEn: "",
    muscleGroup: custom.muscleGroup,
    secondaryMuscles: custom.secondaryMuscles,
    equipment: custom.equipment,
    // Required by the type; not shown for personal exercises.
    difficulty: "beginner",
    imageKey: "custom",
    imagePath: custom.image,
    instructions: [],
    custom: true,
    archived: custom.archivedAt !== undefined,
  };
}

/** Exercise id → personal note. */
export function sanitizeExerciseNotes(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === "string" && entry[1].trim() !== "",
    ),
  );
}

export type LibraryFilter = MuscleGroup | "all" | "custom";

export function matchesFilter(exercise: Exercise, filter: LibraryFilter): boolean {
  if (filter === "all") return true;
  return filter === "custom" ? exercise.custom === true : exercise.muscleGroup === filter;
}

/** Filter chips with counts taken from the list, so they stay right as it grows. */
export function libraryFilters(
  exercises: Exercise[],
): Array<{ value: LibraryFilter; label: string; count: number }> {
  const values: LibraryFilter[] = [
    "all",
    ...(exercises.some((e) => e.custom) ? (["custom"] as const) : []),
    ...(Object.keys(MUSCLE_GROUP_LABELS) as MuscleGroup[]),
  ];
  return values
    .map((value) => ({
      value,
      label:
        value === "all" ? "הכל" : value === "custom" ? "אישיים" : MUSCLE_GROUP_LABELS[value],
      count: exercises.filter((e) => matchesFilter(e, value)).length,
    }))
    .filter((f) => f.count > 0);
}

/**
 * Stand-ins for an exercise: the same primary muscle group, closest first. Sharing
 * equipment and secondary groups counts as closer; ties keep the library's order.
 */
export function suggestAlternatives(
  exercise: Exercise,
  library: Exercise[],
  exclude: ReadonlySet<string>,
  limit = 6,
): Exercise[] {
  const score = (candidate: Exercise) =>
    (candidate.equipment === exercise.equipment ? 2 : 0) +
    candidate.secondaryMuscles.filter((m) => exercise.secondaryMuscles.includes(m)).length;
  return library
    .filter(
      (e) =>
        e.muscleGroup === exercise.muscleGroup && e.id !== exercise.id && !exclude.has(e.id),
    )
    .sort((a, b) => score(b) - score(a))
    .slice(0, limit);
}

/**
 * Put another exercise in place of `fromId`. Completed sets are never dropped and never
 * move to the new exercise: when there are any, the original keeps exactly those and
 * the new one follows it with the sets that were left. `previous` prefills the new
 * sets, unmarked. Unchanged when the new exercise is already in the workout.
 */
export function replaceExercise(
  entries: WorkoutExerciseEntry[],
  fromId: string,
  toId: string,
  previous: SetEntry[] | null,
): WorkoutExerciseEntry[] {
  if (entries.some((e) => e.exerciseId === toId)) return entries;
  return entries.flatMap((entry) => {
    if (entry.exerciseId !== fromId) return [entry];
    const done = entry.sets.filter((s) => s.completed);
    const left = Math.max(1, entry.sets.length - done.length);
    const replacement: WorkoutExerciseEntry = {
      exerciseId: toId,
      sets: Array.from({ length: left }, (_, i) => {
        const last = previous?.[Math.min(i, previous.length - 1)];
        return {
          setNumber: i + 1,
          weightKg: last?.weightKg ?? 0,
          reps: last?.reps ?? 0,
          completed: false,
        };
      }),
    };
    if (done.length === 0) return [replacement];
    return [
      { ...entry, sets: done.map((s, i) => ({ ...s, setNumber: i + 1 })) },
      replacement,
    ];
  });
}
