"use client";

import type { ActiveWorkoutDraft } from "@/lib/active-workout-draft";
import type { WorkoutTemplate } from "@/lib/fitness-types";
import {
  useWeeklyPlan,
  useWorkoutTemplates,
  useWorkouts,
} from "@/lib/fitness-store";
import { buildPlanWeek } from "@/lib/weekly-plan";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  CheckIcon,
  DumbbellIcon,
  PlayIcon,
  PlusIcon,
  TrashIcon,
} from "@/components/ui/icons";

const PRIMARY =
  "flex-1 bg-none! bg-[color:var(--accent-strength)]! shadow-none!";

/**
 * What to do now: resume the unsaved workout, else start today's planned one.
 * A free workout is always available, and leads when nothing else is waiting.
 */
export function TodayActions({
  draft,
  onResume,
  onDiscard,
  onStartTemplate,
  onStartFree,
}: {
  /** The unsaved workout, or null when there is nothing worth resuming. */
  draft: ActiveWorkoutDraft | null;
  onResume: () => void;
  onDiscard: () => void;
  onStartTemplate: (template: WorkoutTemplate) => void;
  onStartFree: () => void;
}) {
  const plan = useWeeklyPlan();
  const templates = useWorkoutTemplates();
  const workouts = useWorkouts();
  const today = buildPlanWeek(plan, templates, workouts).days.find(
    (d) => d.isToday,
  );
  const planned = !draft && !today?.session ? today?.template : undefined;

  let icon = <DumbbellIcon className="h-5 w-5" />;
  let title = "אין אימון מתוכנן להיום";
  let detail = "אפשר להתחיל אימון חופשי או לבחור תבנית";
  if (draft) {
    const sets = draft.entries.reduce((n, e) => n + e.sets.length, 0);
    icon = <PlayIcon className="h-5 w-5" />;
    title = draft.title.trim() || "אימון ללא כותרת";
    detail = `אימון שלא נשמר · ${draft.entries.length} תרגילים · ${sets} סטים`;
  } else if (today?.session) {
    icon = <CheckIcon className="h-5 w-5" />;
    title = today.title;
    detail = "האימון של היום הושלם";
  } else if (planned) {
    title = today!.title;
    detail = `האימון של היום · ${planned.exerciseIds.length} תרגילים`;
  } else if (today?.plan?.type === "rest") {
    title = "היום יום מנוחה";
    detail = "לפי התוכנית השבועית";
  }

  return (
    <Card data-testid="today-actions">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--accent-strength-soft)] text-[color:var(--accent-strength)]">
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[16px] font-bold leading-tight text-foreground">
            {title}
          </h2>
          <p className="mt-0.5 text-[12.5px] text-muted">{detail}</p>
        </div>
        {draft && (
          <button
            type="button"
            onClick={onDiscard}
            aria-label="מחק טיוטה"
            className="tap -me-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:text-red-500"
          >
            <TrashIcon className="h-[18px] w-[18px]" />
          </button>
        )}
      </div>
      <div className="mt-3 flex gap-2">
        {draft && (
          <Button className={PRIMARY} onClick={onResume}>
            <PlayIcon className="h-[18px] w-[18px]" /> המשך אימון
          </Button>
        )}
        {planned && (
          <Button className={PRIMARY} onClick={() => onStartTemplate(planned)}>
            <PlayIcon className="h-[18px] w-[18px]" /> התחל אימון
          </Button>
        )}
        <Button
          variant={draft || planned ? "secondary" : "primary"}
          className={draft || planned ? "flex-1" : PRIMARY}
          onClick={onStartFree}
        >
          <PlusIcon className="h-4 w-4" /> אימון חופשי
        </Button>
      </div>
    </Card>
  );
}
