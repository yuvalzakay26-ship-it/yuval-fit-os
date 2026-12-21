"use client";

import { useCallback, useLayoutEffect, useState } from "react";
import type { SetEntry, WorkoutSession } from "@/lib/fitness-types";
import { formatDurationWords } from "@/lib/gym-attendance";
import { getExerciseById } from "@/lib/seed-exercises";
import { formatHebrewDate } from "@/lib/utils";
import { sessionDurationMs, sessionMetrics } from "@/lib/workout-metrics";
import { workoutIdentity } from "@/lib/workout-theme";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CheckIcon, ChevronIcon, PencilIcon } from "@/components/ui/icons";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { MuscleDots } from "./MuscleChips";
import { NoCompletedSets } from "./NoCompletedSets";
import { WorkoutEditor } from "./WorkoutEditor";

function setText({ weightKg, reps }: SetEntry): string {
  if (weightKg > 0) return `${weightKg} ק"ג${reps > 0 ? ` × ${reps}` : ""}`;
  return reps > 0 ? `${reps} חזרות` : "ללא משקל וחזרות";
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl bg-surface-2 px-3 py-2">
      <dt className="text-[11.5px] font-medium text-muted">{label}</dt>
      <dd className="mt-0.5 text-[15px] font-bold tabular-nums text-foreground">{value}</dd>
    </div>
  );
}

/** One saved workout in full, exactly as recorded, with a way to correct it. */
export function WorkoutDetail({
  session,
  onClose,
}: {
  session: WorkoutSession;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const stopEditing = useCallback(() => setEditing(false), []);
  // Opened from somewhere down the list, or switched to or from the editor.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [editing]);

  if (editing) {
    return (
      <WorkoutEditor
        session={session}
        onSaved={() => {
          setSaved(true);
          setEditing(false);
        }}
        onCancel={stopEditing}
      />
    );
  }

  const metrics = sessionMetrics(session);
  const volume = Math.round(metrics.volumeKg);
  const duration = sessionDurationMs(session);

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={onClose}
        className="tap -ms-2 flex h-11 items-center gap-1.5 rounded-xl px-2 text-[14px] font-semibold text-muted hover:text-foreground"
      >
        <ChevronIcon className="h-4 w-4" /> חזרה להיסטוריה
      </button>

      <Card
        data-testid="workout-detail"
        style={workoutIdentity(session.muscleGroups).style}
        className="space-y-3"
      >
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="break-words text-[19px] font-extrabold leading-tight text-foreground">
              {session.title}
            </h2>
            <p className="mt-1 text-[13px] text-muted">
              {formatHebrewDate(session.date)} {session.date.slice(0, 4)}
            </p>
          </div>
          <Button
            variant="secondary"
            className="shrink-0"
            onClick={() => {
              setSaved(false);
              setEditing(true);
            }}
          >
            <PencilIcon className="h-4 w-4" /> עריכה
          </Button>
        </div>
        <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[12px] text-muted">
          <MuscleDots groups={session.muscleGroups} />
        </div>
        {metrics.sets === 0 && <NoCompletedSets />}
        <dl className="grid grid-cols-2 gap-2 [&>:last-child:nth-child(odd)]:col-span-2">
          <Stat label="תרגילים שבוצעו" value={metrics.exercises} />
          <Stat label="סטים שבוצעו" value={metrics.sets} />
          {/* Bodyweight-only sessions have no volume worth showing. */}
          {volume > 0 && <Stat label="נפח" value={`${volume.toLocaleString()} ק"ג`} />}
          <Stat
            label="משך האימון"
            value={
              duration === null
                ? "לא תועד"
                : duration < 60_000
                  ? "פחות מדקה"
                  : formatDurationWords(duration)
            }
          />
        </dl>
        {saved && (
          <p
            role="status"
            className="text-[13px] font-semibold text-emerald-700 dark:text-emerald-400"
          >
            השינויים נשמרו
          </p>
        )}
      </Card>

      {session.exercises.map((entry, index) => {
        const exercise = getExerciseById(entry.exerciseId);
        const name = exercise?.nameHe ?? entry.exerciseId;
        return (
          <section
            key={index}
            aria-label={name}
            className="rounded-2xl border border-border bg-surface p-3 shadow-soft"
          >
            <div className="flex items-center gap-3">
              {exercise && (
                <ExerciseImage
                  imagePath={exercise.imagePath}
                  alt=""
                  muscleGroup={exercise.muscleGroup}
                  imageKey={exercise.imageKey}
                  sizes="40px"
                  className="h-10 w-10 shrink-0"
                />
              )}
              <h3 className="min-w-0 flex-1 text-[15px] font-bold leading-tight text-foreground">
                {name}
              </h3>
            </div>
            <ul className="mt-2 divide-y divide-border">
              {entry.sets.map((set, i) => (
                <li key={i} className="flex items-center gap-3 py-2 text-[13.5px] tabular-nums">
                  <span className="w-10 shrink-0 text-muted">סט {set.setNumber}</span>
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold text-foreground">{setText(set)}</span>
                    {set.note && (
                      <span className="block break-words text-[12px] text-muted">{set.note}</span>
                    )}
                  </span>
                  {set.completed === true ? (
                    <span className="flex shrink-0 items-center gap-1 text-[12.5px] font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckIcon className="h-4 w-4" /> בוצע
                    </span>
                  ) : (
                    <span className="shrink-0 text-[12.5px] text-muted">לא סומן כבוצע</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
