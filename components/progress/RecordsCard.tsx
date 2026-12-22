"use client";

import { useState } from "react";
import Link from "next/link";
import type { WorkoutSession } from "@/lib/fitness-types";
import { personalRecords } from "@/lib/progress-insights";
import { getExerciseById, MUSCLE_GROUP_LABELS } from "@/lib/seed-exercises";
import { muscleGroupColor } from "@/lib/workout-theme";
import { Card } from "@/components/ui/Card";
import { ChevronIcon } from "@/components/ui/icons";

const SHOWN = 5;

function shortDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day}.${month}.${String(year).slice(2)}`;
}

/** The heaviest completed set of every exercise, linking to its history. */
export function RecordsCard({ workouts }: { workouts: WorkoutSession[] }) {
  const [all, setAll] = useState(false);
  const records = personalRecords(workouts, Infinity);

  if (records.length === 0) {
    return (
      <Card className="p-4 text-center text-[13px] leading-relaxed text-muted">
        השיאים יופיעו כאן אחרי שתסמן סטים עם משקל כבוצעו.
      </Card>
    );
  }

  return (
    <Card data-testid="progress-records" className="px-4 py-1">
      <ul className="divide-y divide-border">
        {(all ? records : records.slice(0, SHOWN)).map((record) => {
          const exercise = getExerciseById(record.exerciseId);
          return (
            <li key={record.exerciseId}>
              <Link
                href={`/exercises/${encodeURIComponent(record.exerciseId)}?from=progress`}
                className="tap flex min-h-[52px] items-center gap-3 py-2"
              >
                <span
                  aria-hidden="true"
                  className="h-7 w-1 shrink-0 rounded-full"
                  style={{
                    background: exercise
                      ? muscleGroupColor(exercise.muscleGroup).accent
                      : "var(--border-strong)",
                  }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold text-foreground">
                    {exercise?.nameHe ?? record.exerciseId}
                  </span>
                  <span className="block text-[11.5px] tabular-nums text-muted">
                    {[
                      exercise && MUSCLE_GROUP_LABELS[exercise.muscleGroup],
                      record.reps > 0 &&
                        (record.reps === 1 ? "חזרה אחת" : `${record.reps} חזרות`),
                      shortDate(record.date),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span className="shrink-0 text-[15px] font-extrabold tabular-nums text-foreground">
                  {`${record.topWeightKg} ק"ג`}
                </span>
                <ChevronIcon className="h-3.5 w-3.5 shrink-0 rotate-180 text-faint" />
              </Link>
            </li>
          );
        })}
      </ul>
      {records.length > SHOWN && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="tap h-11 w-full border-t border-border text-[13px] font-semibold text-accent"
        >
          {all ? "הצג פחות" : `כל השיאים (${records.length})`}
        </button>
      )}
    </Card>
  );
}
