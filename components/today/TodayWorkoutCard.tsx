"use client";

import Link from "next/link";
import {
  hasMeaningfulWorkoutDraft,
  useActiveWorkoutDraft,
} from "@/lib/active-workout-draft";
import { todaysWorkout } from "@/lib/analytics";
import { useWorkouts } from "@/lib/fitness-store";
import { formatHebrewDate } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { CheckIcon, DumbbellIcon, PlayIcon } from "@/components/ui/icons";

/**
 * The day's workout in one row: resume an unsaved draft, else show what was
 * completed today, else start a new one. Read-only over the draft; continuing or
 * discarding it stays with `DraftRestoreCard` in the workouts hub.
 */
export function TodayWorkoutCard() {
  const workouts = useWorkouts();
  const draft = useActiveWorkoutDraft();
  const completed = todaysWorkout(workouts);

  let state: {
    icon: React.ReactNode;
    title: string;
    detail: string;
    href: string;
    cta: string;
    /** Solid button for start/resume; quiet once the workout is done. */
    primary: boolean;
  };

  if (draft && hasMeaningfulWorkoutDraft(draft)) {
    const sets = draft.entries.reduce((n, e) => n + e.sets.length, 0);
    state = {
      icon: <PlayIcon className="h-5 w-5" />,
      title: draft.title.trim() || "אימון ללא כותרת",
      detail: `אימון בתהליך · ${draft.entries.length} תרגילים · ${sets} סטים`,
      href: "/workouts",
      cta: "המשך",
      primary: true,
    };
  } else if (completed) {
    state = {
      icon: <CheckIcon className="h-5 w-5" />,
      title: completed.title,
      detail: "הושלם היום",
      href: "/workouts",
      cta: "צפה",
      primary: false,
    };
  } else {
    const last = workouts[0];
    state = {
      icon: <DumbbellIcon className="h-5 w-5" />,
      title: "אימון",
      detail: last
        ? `אחרון: ${last.title}, ${formatHebrewDate(last.date)}`
        : "עוד לא תיעדת אימון",
      href: "/workouts?new=1",
      cta: "התחל אימון",
      primary: true,
    };
  }

  return (
    <Card className="flex items-center gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--accent-strength-soft)] text-[color:var(--accent-strength)]">
        {state.icon}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[15px] font-bold leading-tight text-foreground">
          {state.title}
        </h2>
        <p className="mt-0.5 truncate text-[12.5px] text-muted">{state.detail}</p>
      </div>
      <Link
        href={state.href}
        aria-label={
          state.title === "אימון" ? state.cta : `${state.cta} אימון: ${state.title}`
        }
        className={`tap flex h-11 shrink-0 items-center rounded-xl px-4 text-[14px] font-bold ${
          state.primary
            ? "bg-[color:var(--accent-strength)] text-[color:var(--accent-contrast)]"
            : "bg-surface-2 text-foreground"
        }`}
      >
        {state.cta}
      </Link>
    </Card>
  );
}
