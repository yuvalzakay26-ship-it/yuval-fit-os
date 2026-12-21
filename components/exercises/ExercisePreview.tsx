import type { Exercise } from "@/lib/fitness-types";
import { MUSCLE_GROUP_LABELS } from "@/lib/seed-exercises";
import { muscleGroupColor } from "@/lib/workout-theme";
import { ExerciseImageViewer } from "./ExerciseImageViewer";
import { ExercisePlaceholder } from "./ExercisePlaceholder";
import { ExerciseVideoButton } from "./ExerciseVideoButton";

/** The full-size image with the exercise's muscles, instructions and video. */
export function ExercisePreview({
  exercise,
  onClose,
}: {
  exercise: Exercise;
  onClose: () => void;
}) {
  const color = muscleGroupColor(exercise.muscleGroup);
  return (
    <ExerciseImageViewer
      open
      onClose={onClose}
      imagePath={exercise.imagePath}
      title={exercise.nameHe}
      subtitle={exercise.nameEn}
      fallback={
        <ExercisePlaceholder
          muscleGroup={exercise.muscleGroup}
          imageKey={exercise.imageKey}
          className="h-full w-full"
        />
      }
    >
      <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] font-semibold">
        <span
          className="rounded-full px-3 py-1"
          style={{ color: color.accent, backgroundColor: color.soft }}
        >
          {MUSCLE_GROUP_LABELS[exercise.muscleGroup]}
        </span>
        {exercise.secondaryMuscles.map((group) => (
          <span key={group} className="rounded-full bg-surface-2 px-3 py-1 text-muted">
            {MUSCLE_GROUP_LABELS[group]}
          </span>
        ))}
        {exercise.video && (
          <ExerciseVideoButton video={exercise.video} className="ms-auto min-h-11" />
        )}
      </div>

      {exercise.instructions.length > 0 && (
        <>
          <h3 className="mb-2 mt-4 text-[14px] font-bold text-foreground">הוראות ביצוע</h3>
          <ol className="space-y-2">
            {exercise.instructions.map((step, i) => (
              <li key={i} className="flex gap-2.5 text-[14px] leading-relaxed text-foreground">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-[11.5px] font-bold tabular-nums text-muted">
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        </>
      )}
      {exercise.notes && (
        <p className="mt-3 rounded-2xl bg-surface-2 px-3.5 py-2.5 text-[13px] leading-relaxed text-muted">
          {exercise.notes}
        </p>
      )}
    </ExerciseImageViewer>
  );
}
