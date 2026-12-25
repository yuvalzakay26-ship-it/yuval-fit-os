"use client";

import Link from "next/link";
import {
  hasMeaningfulWorkoutDraft,
  useActiveWorkoutDraft,
} from "@/lib/active-workout-draft";
import { todaysWorkout } from "@/lib/analytics";
import {
  useWeeklyPlan,
  useWorkoutTemplates,
  useWorkouts,
} from "@/lib/fitness-store";
import { formatHebrewDate } from "@/lib/utils";
import { buildPlanWeek } from "@/lib/weekly-plan";
import { isCompletedWorkout } from "@/lib/workout-metrics";
import { Card } from "@/components/ui/Card";
import { CheckIcon, DumbbellIcon, PlayIcon } from "@/components/ui/icons";

/**
 * The day's workout in one row: resume an unsaved draft, else start today's
 * planned workout, else show what was completed today, else start a new one. Read-only over the draft; continuing or
 * discarding it stays with `DraftRestoreCard` in the workouts hub.
 */
export function TodayWorkoutCard() {
  const workouts = useWorkouts();
  const draft = useActiveWorkoutDraft();
  const plan = useWeeklyPlan();
  const templates = useWorkoutTemplates();
  const planned = buildPlanWeek(plan, templates, workouts).days.find(
    (d) => d.isToday,
  );
  const completed = planned?.session ?? todaysWorkout(workouts);

  let state: {
    icon: React.ReactNode;
    title: string;
    detail: string;
    href: string;
    cta: string;
    /** Accessible name when the visible label isn't specific enough alone. */
    label?: string;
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
      label: `המשך אימון: ${draft.title.trim() || "אימון ללא כותרת"}`,
      primary: true,
    };
  } else if (planned?.template && !planned.session) {
    state = {
      icon: <DumbbellIcon className="h-5 w-5" />,
      title: planned.title,
      detail: `מתוכנן להיום · ${planned.template.exerciseIds.length} תרגילים`,
      href: `/workouts?start=${encodeURIComponent(planned.template.id)}`,
      cta: "התחל אימון",
      label: `התחל אימון: ${planned.title}`,
      primary: true,
    };
  } else if (completed) {
    state = {
      icon: <CheckIcon className="h-5 w-5" />,
      title: completed.title,
      detail: "הושלם היום",
      href: "/workouts?tab=history",
      cta: "צפה",
      label: `צפה באימון: ${completed.title}`,
      primary: false,
    };
  } else if (planned?.plan?.type === "rest") {
    state = {
      icon: <DumbbellIcon className="h-5 w-5" />,
      title: "יום מנוחה",
      detail: "לפי התוכנית השבועית",
      href: "/workouts?new=1",
      cta: "התחל אימון",
      primary: false,
    };
  } else {
    const last = workouts.find(isCompletedWorkout);
    state = {
      icon: <DumbbellIcon className="h-5 w-5" />,
      title: "אימון",
      detail: last
        ? `אחרון: ${last.title}, ${formatHebrewDate(last.date)}`
        : "עוד לא השלמת אימון",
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
        aria-label={state.label ?? state.cta}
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
