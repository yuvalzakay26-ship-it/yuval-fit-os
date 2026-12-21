# Exercise management V1

All of it is local. Pure logic is in `lib/exercise-library.ts`.

## Personal exercises

- Stored as `CustomExercise` under `yfos:custom-exercises:v1`; created and edited in
  `CustomExerciseForm`, from the library or from the exercise picker (which then adds
  the new exercise).
- `customToExercise` turns them into ordinary `Exercise` objects. The store registers
  them with `setCustomExerciseSource`, so `getExerciseById` finds them everywhere:
  templates, workouts, history and analytics. Lists to pick from use `useExerciseLibrary`.
  Components that render an exercise from the URL use `useExercise`, which is hydration-safe.
- **Removing** archives an exercise that a workout, a template or the active workout still
  names: it leaves the library and pickers, and everything that uses it keeps working. It
  can be put back from its history page. An unreferenced one is deleted with its note.
- **Photos** (`lib/exercise-photo.ts`) become JPEGs of at most 480 px and 60,000
  characters. Personal exercises together may take 1,000,000 characters, so photos can't
  crowd workouts out of the browser's storage. Beyond that, saving is refused and says so.

## Notes

One note per exercise id, built-in or personal, under `yfos:exercise-notes:v1`
(`ExerciseNote`). It shows in the open workout card, the library and the history page, and
is saved on every keystroke. The notes field of a personal exercise is this same note.

## Replacing during a workout

"⋯" → "החלפת תרגיל", hidden once every set is done. The picker suggests exercises with the
same primary group, closest first by equipment and secondary groups (`suggestAlternatives`).
`replaceExercise` never drops or moves completed sets: the original keeps exactly those, and
the new exercise follows it with the sets that were left. New sets are prefilled from that
exercise's own last workout, unmarked. Templates are not changed.

## Screen

`Settings.keepScreenAwake`, off by default, in the workout settings (gear).
`useWakeLock` runs in `WorkoutDock`, so the lock exists only while a workout with exercises
is open. It is requested again when the app returns to the foreground. Unsupported
browsers show a disabled option with an explanation.

Checks: `e2e/exercise-management.spec.ts`.
