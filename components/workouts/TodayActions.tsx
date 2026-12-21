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

function draftText(draft: ActiveWorkoutDraft): { title: string; detail: string } {
  const sets = draft.entries.reduce((n, e) => n + e.sets.length, 0);
  return {
    title: draft.title.trim() || "אימון ללא כותרת",
    detail: `אימון שלא נשמר · ${draft.entries.length} תרגילים · ${sets} סטים`,
  };
}

function DiscardDraftButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="מחק טיוטה"
      className="tap -me-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:text-red-500"
    >
      <TrashIcon className="h-[18px] w-[18px]" />
    </button>
  );
}

/** One-row way back to the unsaved workout, where {@link TodayActions} isn't shown. */
export function DraftResumeBar({
  draft,
  onResume,
  onDiscard,
}: {
  draft: ActiveWorkoutDraft;
  onResume: () => void;
  onDiscard: () => void;
}) {
  const { title, detail } = draftText(draft);
  return (
    <Card data-testid="draft-resume-bar" className="flex items-center gap-2 px-3.5! py-2.5!">
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[14.5px] font-bold leading-tight text-foreground">
          {title}
        </h2>
        <p className="mt-0.5 text-[12px] leading-snug text-muted">{detail}</p>
      </div>
      <Button className={`${PRIMARY} flex-none! px-3!`} onClick={onResume}>
        <PlayIcon className="h-4 w-4" /> המשך אימון
      </Button>
      <DiscardDraftButton onClick={onDiscard} />
    </Card>
  );
}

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
    icon = <PlayIcon className="h-5 w-5" />;
    ({ title, detail } = draftText(draft));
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
        {draft && <DiscardDraftButton onClick={onDiscard} />}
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
