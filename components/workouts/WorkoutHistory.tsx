"use client";

import { useEffect, useRef, useState } from "react";
import type { WorkoutSession } from "@/lib/fitness-types";
import { getExerciseById } from "@/lib/seed-exercises";
import { cn, formatHebrewDate } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { BookmarkIcon, CheckIcon, ChevronDownIcon, TrashIcon } from "@/components/ui/icons";
import { workoutIdentity } from "@/lib/workout-theme";
import { MuscleDots } from "./MuscleChips";

function sessionVolume(session: WorkoutSession): number {
  return session.exercises.reduce(
    (total, entry) =>
      total + entry.sets.reduce((s, set) => s + set.weightKg * set.reps, 0),
    0,
  );
}

export function WorkoutHistory({
  workouts,
  onDelete,
  onSaveAsTemplate,
}: {
  workouts: WorkoutSession[];
  onDelete: (id: string) => void;
  onSaveAsTemplate?: (session: WorkoutSession) => void;
}) {
  // Briefly swap the bookmark for a check after saving a template.
  const [savedTemplateFor, setSavedTemplateFor] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    },
    [],
  );

  const handleSaveAsTemplate = (session: WorkoutSession) => {
    onSaveAsTemplate?.(session);
    setSavedTemplateFor(session.id);
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setSavedTemplateFor(null), 2000);
  };

  return (
    <Card className="p-0!">
      <ul className="divide-y divide-border">
        {workouts.map((session) => {
          const totalSets = session.exercises.reduce((n, e) => n + e.sets.length, 0);
          const volume = Math.round(sessionVolume(session));
          const open = openId === session.id;
          return (
            <li key={session.id} style={workoutIdentity(session.muscleGroups).style}>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenId(open ? null : session.id)}
                className="tap flex w-full items-center gap-3 px-3.5 py-3 text-start"
              >
                <span
                  aria-hidden="true"
                  className="h-9 w-1 shrink-0 rounded-full bg-[color:var(--mg)]"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[15px] font-bold leading-tight text-foreground">
                      {session.title}
                    </span>
                    <span className="shrink-0 text-[12px] text-muted">
                      {formatHebrewDate(session.date)}
                    </span>
                  </span>
                  <span className="mt-1 block text-[12.5px] tabular-nums text-muted">
                    {session.exercises.length} תרגילים · {totalSets} סטים
                    {/* Bodyweight-only sessions have no volume worth showing. */}
                    {volume > 0 && ` · נפח ${volume.toLocaleString()} ק"ג`}
                  </span>
                </span>
                <ChevronDownIcon
                  className={cn(
                    "h-4 w-4 shrink-0 text-faint transition-transform",
                    open && "rotate-180",
                  )}
                />
              </button>

              {open && (
                <div className="space-y-3 px-3.5 pb-3 ps-[30px]">
                  <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[12px] text-muted">
                    <MuscleDots groups={session.muscleGroups} />
                  </div>
                  <ul className="space-y-1.5">
                    {session.exercises.map((entry) => {
                      const top = entry.sets.reduce(
                        (best, s) => (s.weightKg > best ? s.weightKg : best),
                        0,
                      );
                      return (
                        <li
                          key={entry.exerciseId}
                          className="flex items-center justify-between gap-2 text-[13px]"
                        >
                          <span className="font-medium text-foreground">
                            {getExerciseById(entry.exerciseId)?.nameHe ??
                              entry.exerciseId}
                          </span>
                          <span className="shrink-0 text-[12px] text-muted">
                            {top > 0
                              ? `${entry.sets.length} × עד ${top} ק"ג`
                              : `${entry.sets.length} סטים`}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="flex gap-2">
                    {onSaveAsTemplate && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleSaveAsTemplate(session)}
                        aria-label="שמירת האימון כתבנית"
                      >
                        {savedTemplateFor === session.id ? (
                          <>
                            <CheckIcon className="h-4 w-4" /> נשמר
                          </>
                        ) : (
                          <>
                            <BookmarkIcon className="h-4 w-4" /> שמור כתבנית
                          </>
                        )}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-600 dark:text-red-400"
                      onClick={() => onDelete(session.id)}
                      aria-label="מחיקת אימון"
                    >
                      <TrashIcon className="h-4 w-4" /> מחק
                    </Button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
