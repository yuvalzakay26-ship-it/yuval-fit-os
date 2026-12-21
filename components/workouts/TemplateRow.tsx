"use client";

import { useState } from "react";
import type { WorkoutTemplate } from "@/lib/fitness-types";
import { workoutIdentity } from "@/lib/workout-theme";
import { Button } from "@/components/ui/Button";
import { PencilIcon, PlayIcon, SparkIcon, TrashIcon } from "@/components/ui/icons";
import { MuscleDots } from "./MuscleChips";

/** One saved template: what it trains, and start / edit / delete. */
export function TemplateRow({
  template,
  recommendedFor,
  onStart,
  onEdit,
  onDelete,
}: {
  template: WorkoutTemplate;
  /** Why this template suits the training profile, when it is the recommended one. */
  recommendedFor?: string;
  onStart: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  if (confirmingDelete) {
    return (
      <li className="flex min-h-16 items-center gap-2 px-3 py-2.5">
        <p className="min-w-0 flex-1 text-[13px] font-semibold text-foreground">
          למחוק את &quot;{template.title}&quot;?
        </p>
        <Button variant="danger" size="sm" onClick={onDelete}>
          מחיקה
        </Button>
        <Button
          autoFocus
          variant="secondary"
          size="sm"
          onClick={() => setConfirmingDelete(false)}
        >
          ביטול
        </Button>
      </li>
    );
  }

  return (
    <li
      style={workoutIdentity(template.muscleGroups).style}
      className="flex min-h-16 items-center gap-2 px-3 py-2.5"
    >
      <button
        type="button"
        onClick={onStart}
        aria-label={`התחל אימון: ${template.title}`}
        className="tap flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[color:var(--mg)] text-[color:var(--accent-contrast)]"
      >
        <PlayIcon className="h-5 w-5" />
      </button>
      <div className="min-w-0 flex-1 ps-1">
        <h2 className="line-clamp-2 text-[15px] font-bold leading-tight text-foreground">
          {template.title}
        </h2>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-muted">
          <span>{template.exerciseIds.length} תרגילים</span>
          <MuscleDots groups={template.muscleGroups} />
        </div>
        {recommendedFor !== undefined && (
          <p
            data-testid="recommended-template"
            className="mt-1 flex items-start gap-1 text-[12px] font-semibold text-accent"
          >
            <SparkIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              מומלץ לך{recommendedFor && ` · ${recommendedFor}`}
            </span>
          </p>
        )}
      </div>
      <div className="-me-2 flex shrink-0">
        <button
          type="button"
          onClick={onEdit}
          aria-label={`עריכת תבנית: ${template.title}`}
          className="tap flex h-11 w-10 items-center justify-center rounded-xl text-muted hover:text-foreground"
        >
          <PencilIcon className="h-[17px] w-[17px]" />
        </button>
        <button
          type="button"
          onClick={() => setConfirmingDelete(true)}
          aria-label={`מחיקת תבנית: ${template.title}`}
          className="tap flex h-11 w-10 items-center justify-center rounded-xl text-muted hover:text-red-500"
        >
          <TrashIcon className="h-[17px] w-[17px]" />
        </button>
      </div>
    </li>
  );
}
