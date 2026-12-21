"use client";

import { useState } from "react";
import Link from "next/link";
import type { Exercise } from "@/lib/fitness-types";
import {
  DIFFICULTY_LABELS,
  EQUIPMENT_LABELS,
  MUSCLE_GROUP_LABELS,
} from "@/lib/seed-exercises";
import type { ExercisePerformance } from "@/lib/analytics";
import { formatHebrewDate, formatSetsSummary } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  ChartIcon,
  ChevronIcon,
  ExpandIcon,
  PencilIcon,
  TrashIcon,
  TrophyIcon,
} from "@/components/ui/icons";
import { ExerciseImage } from "./ExerciseImage";
import { ExerciseImageViewer } from "./ExerciseImageViewer";
import { ExerciseNote } from "./ExerciseNote";
import { ExerciseVideoButton } from "./ExerciseVideoButton";

export function ExerciseCard({
  exercise,
  performance,
  onEdit,
  onRemove,
}: {
  exercise: Exercise;
  performance?: ExercisePerformance | null;
  /** Personal exercises only. */
  onEdit?: () => void;
  onRemove?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);

  return (
    <Card className="overflow-hidden p-0">
      <button
        onClick={() => setOpen((v) => !v)}
        className="tap flex w-full items-center gap-3.5 p-3 text-right"
        aria-expanded={open}
      >
        <ExerciseImage
          key={exercise.imagePath}
          imagePath={exercise.imagePath}
          alt={exercise.nameHe}
          muscleGroup={exercise.muscleGroup}
          imageKey={exercise.imageKey}
          sizes="72px"
          className="h-[72px] w-[72px] shrink-0"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-bold leading-tight text-foreground">
            {exercise.nameHe}
          </p>
          <p className="truncate text-[12px] text-faint">{exercise.nameEn}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge tone="accent">{MUSCLE_GROUP_LABELS[exercise.muscleGroup]}</Badge>
            <Badge tone="muted">{EQUIPMENT_LABELS[exercise.equipment]}</Badge>
            <Badge tone="muted">
              {exercise.custom ? "אישי" : DIFFICULTY_LABELS[exercise.difficulty]}
            </Badge>
          </div>
        </div>
        <ChevronIcon
          className={`h-4 w-4 shrink-0 rotate-90 text-faint transition-transform duration-200 ${
            open ? "-rotate-90" : ""
          }`}
        />
      </button>

      {open && (
        <div className="animate-fade-up border-t border-border px-4 pb-4 pt-3.5">
          {exercise.imagePath && (
            <>
              {/* Tapping the image (or the pill) opens the fullscreen viewer,
                  which shows the uncropped image with object-contain. */}
              <button
                type="button"
                onClick={() => setViewerOpen(true)}
                aria-label="פתח תמונה גדולה"
                className="tap relative mb-3.5 block w-full"
              >
                <ExerciseImage
                  imagePath={exercise.imagePath}
                  alt={exercise.nameHe}
                  muscleGroup={exercise.muscleGroup}
                  imageKey={exercise.imageKey}
                  sizes="(max-width: 448px) 100vw, 416px"
                  className="aspect-[4/3] w-full"
                />
                <span className="pointer-events-none absolute bottom-2 end-2 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                  <ExpandIcon className="h-3.5 w-3.5" />
                  הגדל תמונה
                </span>
              </button>
              <ExerciseImageViewer
                imagePath={exercise.imagePath}
                title={exercise.nameHe}
                subtitle={exercise.nameEn}
                video={exercise.video}
                open={viewerOpen}
                onClose={() => setViewerOpen(false)}
              />
            </>
          )}
          {exercise.video && (
            <div className="mb-3.5">
              <ExerciseVideoButton video={exercise.video} />
            </div>
          )}
          {performance ? (
            <div className="mb-3.5 flex items-center gap-2.5 rounded-2xl bg-[color:var(--accent-soft)] px-3.5 py-2.5">
              <TrophyIcon className="h-5 w-5 shrink-0 text-accent" />
              <div className="min-w-0 text-[12px] leading-tight">
                <p className="truncate font-bold text-accent">
                  <span dir="ltr" className="tabular-nums">
                    {formatSetsSummary(performance.sets)}
                  </span>{" "}
                  · {performance.totalSets} סטים
                </p>
                <p className="text-muted">ביצוע אחרון · {formatHebrewDate(performance.date)}</p>
              </div>
            </div>
          ) : (
            <p className="mb-3.5 text-[12.5px] text-muted">
              עדיין לא תועד ביצוע לתרגיל זה.
            </p>
          )}
          <Link
            href={`/exercises/${encodeURIComponent(exercise.id)}`}
            className="tap mb-3.5 flex min-h-11 items-center gap-2.5 rounded-2xl border border-border px-3.5 text-[13.5px] font-semibold text-foreground"
          >
            <ChartIcon className="h-5 w-5 shrink-0 text-accent" />
            <span className="flex-1">היסטוריית ביצועים</span>
            <ChevronIcon className="h-4 w-4 shrink-0 rotate-180 text-faint" />
          </Link>

          <ExerciseNote exerciseId={exercise.id} name={exercise.nameHe} className="mb-3.5" />

          {exercise.instructions.length > 0 && (
            <p className="mb-2 text-[12px] font-bold uppercase tracking-wide text-faint">
              הוראות ביצוע
            </p>
          )}
          <ol className="space-y-2">
            {exercise.instructions.map((step, i) => (
              <li key={i} className="flex gap-2.5 text-[13.5px] leading-relaxed text-muted">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-[11px] font-bold text-accent">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          {exercise.secondaryMuscles.length > 0 && (
            <p className="mt-3.5 text-[12px] text-muted">
              <span className="font-semibold text-foreground">שרירים משניים: </span>
              {exercise.secondaryMuscles.map((m) => MUSCLE_GROUP_LABELS[m]).join(", ")}
            </p>
          )}

          {exercise.notes && (
            <div className="mt-2.5 rounded-2xl bg-surface-2 px-3.5 py-2.5 text-[12.5px] italic leading-relaxed text-muted">
              💡 {exercise.notes}
            </div>
          )}

          {onEdit && onRemove && (
            <div className="mt-3.5 flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={onEdit}>
                <PencilIcon className="h-4 w-4" /> עריכה
              </Button>
              <Button
                variant="ghost"
                className="text-red-600 dark:text-red-400"
                onClick={onRemove}
              >
                <TrashIcon className="h-4 w-4" /> הסרה
              </Button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
