"use client";

import { useState } from "react";
import type { WorkoutSession } from "@/lib/fitness-types";
import { comparisonWeek, muscleRows, muscleWeek, type MuscleWeek } from "@/lib/muscle-analytics";
import { MUSCLE_GROUP_LABELS } from "@/lib/seed-exercises";
import { muscleGroupColor } from "@/lib/workout-theme";
import { Card } from "@/components/ui/Card";
import { ChevronIcon } from "@/components/ui/icons";

const setsText = (n: number) => (n === 1 ? "סט אחד" : `${n} סטים`);

function changeText(now: number, before: number): string {
  if (now === before) return "ללא שינוי";
  return now > before ? `${now - before} יותר` : `${before - now} פחות`;
}

function weekRange({ start, end }: MuscleWeek): string {
  const [year, startMonth, startDay] = start.split("-").map(Number);
  const [endYear, endMonth, endDay] = end.split("-").map(Number);
  const suffix = endYear === new Date().getFullYear() && endYear === year ? "" : `.${endYear}`;
  return `${startDay}.${startMonth} – ${endDay}.${endMonth}${suffix}`;
}

function Bar({
  value,
  max,
  color,
  thin,
}: {
  value: number;
  max: number;
  color: string;
  thin?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className={`${thin ? "h-1" : "h-2.5"} overflow-hidden rounded-e bg-surface-2`}
    >
      <div
        className="h-full rounded-e"
        style={{
          width: `${max ? (value / max) * 100 : 0}%`,
          background: color,
          opacity: thin ? 0.55 : undefined,
        }}
      />
    </div>
  );
}

/** Completed sets per muscle group, one week at a time. Derived, never stored. */
export function MuscleGroupCard({ workouts }: { workouts: WorkoutSession[] }) {
  // Weeks back from the current one, so it stays right when a new week begins.
  const [offset, setOffset] = useState(0);
  const now = new Date();
  const week = muscleWeek(workouts, offset, now);
  const previous = comparisonWeek(workouts, offset, now);
  const before =
    offset < 0 || now.getDay() === 6
      ? "בשבוע שלפניו"
      : now.getDay() === 0
        ? "באותו יום בשבוע שעבר"
        : "באותם ימים בשבוע שעבר";
  const rows = muscleRows(week, previous);
  const max = Math.max(0, ...rows.map((r) => Math.max(r.primary, r.secondary)));
  const comparable = previous.totalSets > 0;
  const hasEarlier = workouts.some((w) => w.date < week.start);

  const arrow =
    "tap flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-foreground hover:bg-surface-2 disabled:opacity-30";

  return (
    <Card data-testid="muscle-analytics" className="space-y-3 p-4">
      <div className="flex items-center justify-between gap-2">
        {/* RTL: the past is on the right. */}
        <button
          type="button"
          aria-label="השבוע הקודם"
          disabled={!hasEarlier}
          onClick={() => setOffset(offset - 1)}
          className={arrow}
        >
          <ChevronIcon className="h-5 w-5" />
        </button>
        <div aria-live="polite" className="text-center">
          <p className="text-[14.5px] font-bold leading-tight text-foreground">
            {offset === 0 ? "השבוע" : offset === -1 ? "שבוע שעבר" : `לפני ${-offset} שבועות`}
          </p>
          <p className="mt-0.5 text-[12px] tabular-nums text-muted">{weekRange(week)}</p>
        </div>
        <button
          type="button"
          aria-label="השבוע הבא"
          disabled={offset === 0}
          onClick={() => setOffset(offset + 1)}
          className={arrow}
        >
          <ChevronIcon className="h-5 w-5 rotate-180" />
        </button>
      </div>

      {week.totalSets === 0 ? (
        <div className="rounded-2xl bg-surface-2 px-4 py-5 text-center">
          <p className="text-[14px] font-semibold text-foreground">
            {workouts.length === 0
              ? "עדיין אין אימונים שמורים"
              : week.workouts === 0
                ? "לא נשמרו אימונים בשבוע הזה"
                : "אין סטים שסומנו כבוצעו בשבוע הזה"}
          </p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
            {comparable
              ? `${before}: ${setsText(previous.totalSets)}.`
              : "החלוקה מחושבת מסטים שסומנו כבוצעו באימונים שמורים."}
          </p>
        </div>
      ) : (
        <>
          <p className="text-[13px] text-muted">
            <span className="text-[22px] font-extrabold tabular-nums text-foreground">
              {week.totalSets}
            </span>{" "}
            {week.totalSets === 1 ? "סט שבוצע" : "סטים שבוצעו"}
            {" · "}
            {!comparable
              ? `אין סטים להשוואה ${before}`
              : week.totalSets === previous.totalSets
                ? `כמו ${before}`
                : `${changeText(week.totalSets, previous.totalSets)} מאשר ${before} (${previous.totalSets})`}
          </p>

          <ul className="space-y-2.5">
            {rows.map((row) => {
              const { accent } = muscleGroupColor(row.group);
              const change =
                comparable && row.primary + row.previousPrimary > 0
                  ? changeText(row.primary, row.previousPrimary)
                  : "";
              return (
                // One grid, so both bars share a scale. Second line: change, secondary.
                <li
                  key={row.group}
                  data-muscle={row.group}
                  className="grid grid-cols-[4.75rem_minmax(0,1fr)_4.25rem] items-center gap-x-2 tabular-nums"
                >
                  <span className="text-[13px] font-bold text-foreground">
                    {MUSCLE_GROUP_LABELS[row.group]}
                  </span>
                  <Bar value={row.primary} max={max} color={accent} />
                  <span className="text-[13px] font-bold text-foreground">
                    {setsText(row.primary)}
                  </span>
                  {(change || row.secondary > 0) && (
                    <>
                      <span className="text-[11.5px] text-muted">{change}</span>
                      {row.secondary > 0 ? (
                        <Bar value={row.secondary} max={max} color={accent} thin />
                      ) : (
                        <span />
                      )}
                      <span className="text-[11.5px] text-muted">
                        {row.secondary > 0 && `${row.secondary} כמשני`}
                      </span>
                    </>
                  )}
                </li>
              );
            })}
          </ul>

          <p className="text-[11.5px] leading-relaxed text-muted">
            {week.unassigned > 0 &&
              `${setsText(week.unassigned)} מתרגילים שאינם בספרייה נכללים בסך הכול ללא שיוך לשריר. `}
            כל סט נספר פעם אחת, לפי השריר הראשי. סטים כשריר משני מוצגים בפס הדק ולא נוספים
            לסך הכול.
          </p>
        </>
      )}
    </Card>
  );
}
