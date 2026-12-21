"use client";

import { useMemo, useState } from "react";
import type { Exercise } from "@/lib/fitness-types";
import { type LibraryFilter, libraryFilters, matchesFilter } from "@/lib/exercise-library";
import { lastPerformance } from "@/lib/analytics";
import { removeCustomExercise, useExerciseLibrary, useWorkouts } from "@/lib/fitness-store";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { PlusIcon } from "@/components/ui/icons";
import { CustomExerciseForm } from "./CustomExerciseForm";
import { ExerciseCard } from "./ExerciseCard";

export function ExerciseLibrary() {
  const workouts = useWorkouts();
  const library = useExerciseLibrary();
  const [picked, setPicked] = useState<LibraryFilter>("all");
  const filters = useMemo(() => libraryFilters(library), [library]);
  // The personal filter goes away with the last personal exercise.
  const filter = filters.some((f) => f.value === picked) ? picked : "all";
  const exercises = useMemo(
    () => library.filter((e) => matchesFilter(e, filter)),
    [library, filter],
  );
  const [editing, setEditing] = useState<Exercise | "new" | null>(null);
  const [removing, setRemoving] = useState<Exercise | null>(null);

  return (
    <div>
      <Button variant="secondary" className="mb-4 w-full" onClick={() => setEditing("new")}>
        <PlusIcon className="h-4 w-4" /> תרגיל אישי חדש
      </Button>

      {/* Horizontally scrollable filter chips. */}
      <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1">
        {filters.map((f) => (
          <button
            key={f.value}
            onClick={() => setPicked(f.value)}
            className={cn(
              "tap shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold",
              filter === f.value
                ? "brand-gradient text-[color:var(--accent-contrast)] shadow-glow"
                : "border border-border bg-surface text-muted hover:text-foreground",
            )}
          >
            {f.label}
            {/* Decorative count — aria-hidden keeps the button's accessible
                name the plain category label (e.g. "גב"), not "גב 19". */}
            <span
              aria-hidden="true"
              className={cn(
                "ms-1.5 tabular-nums text-[11px] font-bold",
                filter === f.value ? "opacity-75" : "text-faint",
              )}
            >
              {f.count}
            </span>
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {exercises.map((exercise) => (
          <ExerciseCard
            key={exercise.id}
            exercise={exercise}
            performance={lastPerformance(workouts, exercise.id)}
            onEdit={exercise.custom ? () => setEditing(exercise) : undefined}
            onRemove={exercise.custom ? () => setRemoving(exercise) : undefined}
          />
        ))}
      </div>

      {editing && (
        <CustomExerciseForm
          exercise={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        title={`להסיר את ${removing?.nameHe ?? ""}?`}
        description="התרגיל יוסר מהספרייה. אימונים ותבניות שכבר כוללים אותו יישארו כמו שהם."
        confirmLabel="הסרה"
        tone="danger"
        onConfirm={() => {
          if (removing) removeCustomExercise(removing.id);
          setRemoving(null);
        }}
        onCancel={() => setRemoving(null)}
      />
    </div>
  );
}
