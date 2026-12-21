"use client";

import { useMemo, useState } from "react";
import type { Weekday, WorkoutTemplate } from "@/lib/fitness-types";
import {
  setWeeklyPlanDay,
  useWeeklyPlan,
  useWorkoutTemplates,
  useWorkouts,
} from "@/lib/fitness-store";
import { cn } from "@/lib/utils";
import { WEEKDAY_NAMES, buildPlanWeek, type PlanWeekDay } from "@/lib/weekly-plan";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CalendarIcon, CheckIcon, ChevronIcon } from "@/components/ui/icons";
import { PlanDaySheet } from "./PlanDaySheet";

function dayStatus(day: PlanWeekDay): string {
  if (day.plan?.type !== "workout") return "";
  if (day.session) {
    return day.session.date === day.date ? "הושלם" : "הושלם במועד אחר";
  }
  if (!day.template) return "התבנית נמחקה, בחר אימון אחר";
  return day.isPast ? "לא הושלם" : "מתוכנן";
}

function DayRow({
  day,
  onOpen,
  onStart,
}: {
  day: PlanWeekDay;
  onOpen: () => void;
  onStart: (template: WorkoutTemplate) => void;
}) {
  const name = WEEKDAY_NAMES[day.weekday];
  const [, month, date] = day.date.split("-").map(Number);
  const isWorkout = day.plan?.type === "workout";
  const title = isWorkout
    ? day.title
    : day.plan?.type === "rest"
      ? "מנוחה"
      : "ללא תכנון";
  const status = dayStatus(day);
  const { template } = day;

  return (
    <li
      className={cn(
        "flex items-center gap-2 rounded-xl",
        day.isToday && "bg-[color:var(--accent-strength-soft)]",
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${name}${day.isToday ? ", היום" : ""}: ${title}${status ? `, ${status}` : ""}`}
        className="tap flex min-h-12 min-w-0 flex-1 items-center gap-3 px-2.5 py-1.5 text-start"
      >
        <span className="w-12 shrink-0">
          <span className="block text-[13px] font-bold leading-tight text-foreground">
            {name}
          </span>
          <span className="block text-[11.5px] text-muted">
            {day.isToday ? "היום" : `${date}.${month}`}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block truncate text-[14px] leading-tight",
              isWorkout ? "font-bold text-foreground" : "text-muted",
            )}
          >
            {title}
          </span>
          {status && (
            <span className="block truncate text-[11.5px] text-muted">{status}</span>
          )}
        </span>
        {day.session ? (
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--accent-strength)] text-[color:var(--accent-contrast)]">
            <CheckIcon className="h-3.5 w-3.5" />
          </span>
        ) : (
          <ChevronIcon className="h-3.5 w-3.5 shrink-0 rotate-180 text-faint" />
        )}
      </button>
      {day.isToday && template && !day.session && (
        <button
          type="button"
          onClick={() => onStart(template)}
          aria-label={`התחל אימון מתוכנן: ${day.title}`}
          className="tap me-1.5 h-10 shrink-0 rounded-xl bg-[color:var(--accent-strength)] px-3.5 text-[13px] font-bold text-[color:var(--accent-contrast)]"
        >
          התחל
        </button>
      )}
    </li>
  );
}

/** The recurring weekly plan against what was actually done this week. */
export function WeeklyPlanCard({
  onStartTemplate,
  onCreateTemplate,
}: {
  onStartTemplate: (template: WorkoutTemplate) => void;
  onCreateTemplate: () => void;
}) {
  const plan = useWeeklyPlan();
  const templates = useWorkoutTemplates();
  const workouts = useWorkouts();
  const week = useMemo(
    () => buildPlanWeek(plan, templates, workouts),
    [plan, templates, workouts],
  );
  const [setup, setSetup] = useState(false);
  const [openDay, setOpenDay] = useState<Weekday | null>(null);

  const hasPlan = Object.keys(plan.days).length > 0;
  const summary = !hasPlan
    ? "שבץ תבניות אימון לימים קבועים בשבוע"
    : [
        week.planned > 0
          ? `${week.completed} מתוך ${week.planned} אימונים הושלמו השבוע`
          : "אין אימונים מתוכננים השבוע",
        week.unplanned > 0 && `${week.unplanned} מחוץ לתוכנית`,
      ]
        .filter(Boolean)
        .join(" · ");

  return (
    <Card>
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--accent-strength-soft)] text-[color:var(--accent-strength)]">
          <CalendarIcon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-bold leading-tight text-foreground">
            תוכנית שבועית
          </h2>
          <p className="mt-0.5 text-[12.5px] text-muted">{summary}</p>
        </div>
      </div>

      {hasPlan || setup ? (
        <>
          {week.planned > 0 && (
            <div
              className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2"
              aria-hidden="true"
            >
              <div
                className="h-full rounded-full bg-[color:var(--accent-strength)] transition-[width] duration-500"
                style={{ width: `${(week.completed / week.planned) * 100}%` }}
              />
            </div>
          )}
          <ul className="-mx-1.5 mt-2">
            {week.days.map((day) => (
              <DayRow
                key={day.weekday}
                day={day}
                onOpen={() => setOpenDay(day.weekday)}
                onStart={onStartTemplate}
              />
            ))}
          </ul>
        </>
      ) : (
        <Button
          variant="secondary"
          className="mt-3 w-full"
          onClick={() => setSetup(true)}
        >
          בנה תוכנית שבועית
        </Button>
      )}

      {openDay !== null && (
        <PlanDaySheet
          day={week.days[openDay]}
          templates={templates}
          onSelect={(next) => {
            setWeeklyPlanDay(openDay, next);
            // Clearing the last day must not collapse the week mid-edit.
            setSetup(true);
            setOpenDay(null);
          }}
          onStart={onStartTemplate}
          onCreateTemplate={onCreateTemplate}
          onClose={() => setOpenDay(null)}
        />
      )}
    </Card>
  );
}
