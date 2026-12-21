// Weekly Training Plan V1: pure derivations over the recurring plan, templates
// and saved workouts. Completion is never stored. It is matched from history on
// every read, so editing the plan can't alter past records and deleting a
// workout un-completes its day. See docs/WEEKLY_PLAN.md.

import type {
  Weekday,
  WeeklyPlan,
  WeeklyPlanDay,
  WorkoutSession,
  WorkoutTemplate,
} from "./fitness-types";
import { startOfWeekISO, toISODate } from "./utils";
import { sessionMetrics } from "./workout-metrics";

export const WEEKDAYS: readonly Weekday[] = [0, 1, 2, 3, 4, 5, 6];

/** Sunday-first Hebrew weekday names, indexed like `Date.getDay()`. */
export const WEEKDAY_NAMES = [
  "ראשון",
  "שני",
  "שלישי",
  "רביעי",
  "חמישי",
  "שישי",
  "שבת",
] as const;

export const EMPTY_WEEKLY_PLAN: WeeklyPlan = { version: 1, days: {} };

/** Rebuild a plan from untrusted JSON (storage or a backup), dropping bad days. */
export function sanitizeWeeklyPlan(value: unknown): WeeklyPlan {
  const rawDays = (value as { days?: unknown } | null | undefined)?.days;
  if (!rawDays || typeof rawDays !== "object") return EMPTY_WEEKLY_PLAN;
  const days: WeeklyPlan["days"] = {};
  for (const weekday of WEEKDAYS) {
    const day = (rawDays as Record<string, unknown>)[weekday] as
      | Record<string, unknown>
      | null
      | undefined;
    if (day?.type === "rest") {
      days[weekday] = { type: "rest" };
    } else if (
      day?.type === "workout" &&
      typeof day.templateId === "string" &&
      day.templateId
    ) {
      days[weekday] = {
        type: "workout",
        templateId: day.templateId,
        title: typeof day.title === "string" ? day.title : "",
      };
    }
  }
  return { version: 1, days };
}

export interface PlanWeekDay {
  weekday: Weekday;
  /** This week's date for the weekday (YYYY-MM-DD). */
  date: string;
  isToday: boolean;
  isPast: boolean;
  plan: WeeklyPlanDay | null;
  /** Live template name, or the last known one when the template was deleted. */
  title: string;
  /** Null for non-workout days and when the template was deleted. */
  template: WorkoutTemplate | null;
  /** The saved workout that completes this day, if any. */
  session: WorkoutSession | null;
}

export interface PlanWeek {
  days: PlanWeekDay[];
  /** Days that are done or can still be done (deleted templates don't count). */
  planned: number;
  completed: number;
  /** Workouts done this week that don't complete a planned day. */
  unplanned: number;
}

/**
 * The current Sunday–Saturday week. A saved workout completes a day when it was
 * started from that day's template: first on the exact date, then as a make-up
 * for the earliest missed day before it. Each workout completes at most one day,
 * and repeats of a template on the same date count once. A workout without a single
 * completed set counts for nothing here.
 */
export function buildPlanWeek(
  plan: WeeklyPlan,
  templates: WorkoutTemplate[],
  workouts: WorkoutSession[],
  now: Date = new Date(),
): PlanWeek {
  const today = toISODate(now);
  const [year, month, date] = startOfWeekISO(now).split("-").map(Number);

  const days = WEEKDAYS.map((weekday): PlanWeekDay => {
    const iso = toISODate(new Date(year, month - 1, date + weekday));
    const entry = plan.days[weekday] ?? null;
    const template =
      entry?.type === "workout"
        ? (templates.find((t) => t.id === entry.templateId) ?? null)
        : null;
    return {
      weekday,
      date: iso,
      isToday: iso === today,
      isPast: iso < today,
      plan: entry,
      title:
        entry?.type === "workout" ? template?.title || entry.title || "אימון" : "",
      template,
      session: null,
    };
  });

  const inWeek = workouts
    .filter(
      (w) =>
        w.date >= days[0].date &&
        w.date <= days[6].date &&
        sessionMetrics(w).sets > 0,
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  const seen = new Set<string>();
  const candidates = inWeek.filter((w) => {
    const key = `${w.date}|${w.templateId}`;
    if (!w.templateId || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const claim = (
    session: WorkoutSession,
    fits: (day: PlanWeekDay) => boolean,
  ): boolean => {
    const day = days.find(
      (d) =>
        !d.session &&
        d.plan?.type === "workout" &&
        d.plan.templateId === session.templateId &&
        fits(d),
    );
    if (day) day.session = session;
    return !!day;
  };
  candidates
    .filter((s) => !claim(s, (d) => d.date === s.date))
    .forEach((s) => claim(s, (d) => d.date < s.date));

  const completed = days.filter((d) => d.session).length;
  return {
    days,
    planned: days.filter((d) => d.session || d.template).length,
    completed,
    unplanned: inWeek.length - completed,
  };
}
