"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  exerciseBest,
  exerciseSessions,
  sessionsInRange,
  weightPoints,
  type ExerciseSession,
  type HistoryRange,
} from "@/lib/exercise-history";
import { useIsClient } from "@/lib/active-workout-draft";
import { restoreCustomExercise, useExercise, useWorkouts } from "@/lib/fitness-store";
import { MUSCLE_GROUP_LABELS } from "@/lib/seed-exercises";
import { cn, formatHebrewDate, formatSet } from "@/lib/utils";
import { setMetrics } from "@/lib/workout-metrics";
import { muscleGroupColor } from "@/lib/workout-theme";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState, SectionHeader } from "@/components/ui/PageHeader";
import { ChartIcon, ChevronIcon } from "@/components/ui/icons";
import { ExerciseImage } from "./ExerciseImage";
import { ExerciseNote } from "./ExerciseNote";
import { WeightChart } from "./WeightChart";

const RANGES: Array<{ value: HistoryRange; label: string }> = [
  { value: "1m", label: "חודש אחרון" },
  { value: "3m", label: "3 חודשים" },
  { value: "all", label: "הכל" },
];
const PAGE = 20;

/** Have the service worker store this page, so it opens offline from now on. */
function useKeepOffline(exerciseId: string) {
  useEffect(() => {
    const keepPage = `/exercises/${encodeURIComponent(exerciseId)}`;
    void navigator.serviceWorker?.ready.then(({ active }) => active?.postMessage({ keepPage }));
  }, [exerciseId]);
}

const fullDate = (iso: string) => `${formatHebrewDate(iso)} ${iso.slice(0, 4)}`;
const setsText = (n: number) => (n === 1 ? "סט אחד" : `${n} סטים`);
const sessionsText = (n: number) => (n === 1 ? "אימון אחד" : `${n} אימונים`);

/** "3 סטים · 24 חזרות · נפח 1,200 ק"ג", without the parts that are zero. */
function totalsText({ sets, reps, volumeKg }: { sets: number; reps: number; volumeKg: number }) {
  const volume = Math.round(volumeKg);
  return [
    setsText(sets),
    reps > 0 && (reps === 1 ? "חזרה אחת" : `${reps.toLocaleString()} חזרות`),
    volume > 0 && `נפח\u00a0${volume.toLocaleString()}\u00a0ק"ג`,
  ]
    .filter(Boolean)
    .join(" · ");
}

function Stat({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: string | number;
  hint: string;
  className?: string;
}) {
  return (
    <div className={cn("rounded-2xl border border-border bg-surface p-3.5 shadow-soft", className)}>
      <dt className="text-[12px] font-medium text-muted">{label}</dt>
      <dd className="mt-1 text-[18px] font-extrabold leading-tight tabular-nums text-foreground">
        {value}
      </dd>
      <dd className="mt-1 text-[12px] leading-snug tabular-nums text-muted">{hint}</dd>
    </div>
  );
}

function SessionCard({ session }: { session: ExerciseSession }) {
  return (
    <li
      data-testid="exercise-session"
      className="rounded-2xl border border-border bg-surface p-3.5 shadow-soft"
    >
      <h3 className="text-[14.5px] font-bold text-foreground">{fullDate(session.date)}</h3>
      <p className="mt-0.5 break-words text-[12px] text-muted">{session.title}</p>
      <ul className="mt-2 divide-y divide-border border-y border-border">
        {session.sets.map((set, i) => (
          <li key={i} className="flex gap-3 py-2 text-[13.5px] tabular-nums">
            <span className="w-12 shrink-0 text-muted">סט {set.setNumber}</span>
            <span className="min-w-0 flex-1 font-semibold text-foreground">
              {formatSet(set)}
              {set.note && (
                <span className="block break-words text-[12px] font-normal text-muted">
                  {set.note}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[12.5px] font-medium tabular-nums text-muted">
        {totalsText(session.metrics)}
      </p>
    </li>
  );
}

/** How one exercise developed over time. Read-only, derived from saved workouts. */
export function ExerciseHistoryView({ exerciseId }: { exerciseId: string }) {
  useKeepOffline(exerciseId);
  const workouts = useWorkouts();
  const fromProgress = useSearchParams().get("from") === "progress";
  const [range, setRange] = useState<HistoryRange>("3m");
  const [shown, setShown] = useState(PAGE);

  const exercise = useExercise(exerciseId);
  // Personal exercises are only known in the browser: don't flash their raw id.
  const isClient = useIsClient();
  const color = exercise
    ? muscleGroupColor(exercise.muscleGroup)
    : { accent: "var(--accent-strength)", soft: "var(--accent-strength-soft)" };
  const all = exerciseSessions(workouts, exerciseId);
  const best = exerciseBest(workouts, exerciseId);
  const sessions = sessionsInRange(all, range);
  const points = weightPoints(sessions);
  const last = all[0];
  const recorded = workouts.some((w) => w.exercises.some((e) => e.exerciseId === exerciseId));

  return (
    <div className="space-y-5">
      <Link
        href={fromProgress ? "/progress" : "/exercises"}
        className="tap -my-2 -ms-2 inline-flex h-11 items-center gap-1.5 rounded-xl px-2 text-[14px] font-semibold text-muted hover:text-foreground"
      >
        <ChevronIcon className="h-4 w-4" />
        {fromProgress ? "חזרה להתקדמות" : "חזרה לתרגילים"}
      </Link>

      <div className="flex items-center gap-3.5">
        {exercise && (
          <ExerciseImage
            imagePath={exercise.imagePath}
            alt=""
            muscleGroup={exercise.muscleGroup}
            imageKey={exercise.imageKey}
            sizes="64px"
            className="h-16 w-16 shrink-0"
          />
        )}
        <div className="min-w-0">
          <h1 className="break-words text-[23px] font-extrabold leading-tight tracking-tight text-foreground">
            {exercise?.nameHe ?? (isClient ? exerciseId : "")}
          </h1>
          <p className="mt-1 text-[13px] text-muted">
            היסטוריית ביצועים
            {exercise && ` · ${MUSCLE_GROUP_LABELS[exercise.muscleGroup]}`}
          </p>
        </div>
      </div>

      {exercise?.archived && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface-2 py-1.5 pe-1.5 ps-3.5">
          <p className="text-[13px] text-muted">התרגיל הוסר מהספרייה.</p>
          <Button variant="secondary" onClick={() => restoreCustomExercise(exerciseId)}>
            החזרה לספרייה
          </Button>
        </div>
      )}
      {exercise && <ExerciseNote exerciseId={exerciseId} name={exercise.nameHe} />}

      {!last ? (
        <EmptyState
          accent={color.accent}
          accentSoft={color.soft}
          icon={<ChartIcon className="h-7 w-7" />}
          title={recorded ? "אין עדיין סטים שבוצעו" : "אין עדיין היסטוריה לתרגיל"}
          description={
            recorded
              ? "התרגיל מופיע באימונים שמורים, אבל אף סט שלו לא סומן כבוצע."
              : "אחרי שתסמן סטים של התרגיל כבוצעו ותשמור את האימון, הביצועים יופיעו כאן."
          }
        />
      ) : (
        <>
          <section>
            <SectionHeader title="מכל הזמנים" accent={color.accent} />
            <dl data-testid="exercise-summary" className="grid grid-cols-2 gap-3">
              <Stat
                className="col-span-2"
                label="ביצוע אחרון"
                value={last.metrics.top ? formatSet(last.metrics.top) : ""}
                hint={`${fullDate(last.date)} · ${totalsText(last.metrics)}`}
              />
              <Stat
                label="שיא אישי"
                value={best ? formatSet({ weightKg: best.weightKg, reps: best.reps }) : "אין עדיין"}
                hint={best ? fullDate(best.date) : "לא תועדו משקל או חזרות"}
              />
              <Stat
                label="אימונים עם סטים שבוצעו"
                value={all.length}
                hint={`מאז ${fullDate(all[all.length - 1].date)}`}
              />
            </dl>
          </section>

          <div
            role="group"
            aria-label="טווח זמן"
            className="grid grid-cols-3 gap-1 rounded-2xl border border-border bg-surface-2 p-1"
          >
            {RANGES.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={range === value}
                onClick={() => {
                  setRange(value);
                  setShown(PAGE);
                }}
                className={cn(
                  "tap h-11 rounded-xl text-[13.5px] outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]",
                  range === value
                    ? "bg-surface font-bold text-foreground shadow-soft dark:bg-[color:var(--border-strong)]"
                    : "font-semibold text-muted",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {sessions.length === 0 ? (
            <EmptyState
              accent={color.accent}
              accentSoft={color.soft}
              icon={<ChartIcon className="h-7 w-7" />}
              title="אין סטים שבוצעו בתקופה הזו"
              description={`הביצוע האחרון היה ב${fullDate(last.date)}.`}
            />
          ) : (
            <>
              <section>
                <SectionHeader title="התקדמות במשקל" accent={color.accent} />
                <Card>
                  {points.length === 0 ? (
                    <p className="py-4 text-center text-[13px] leading-relaxed text-muted">
                      אין גרף משקל: הסטים שבוצעו בתקופה הזו תועדו ללא משקל.
                    </p>
                  ) : (
                    <>
                      <WeightChart key={range} points={points} color={color.accent} />
                      <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                        {points.length === 1
                          ? "יש יום אימון אחד עם משקל בתקופה הזו. מגמה תופיע מהיום השני."
                          : 'הסט הכבד ביותר שבוצע בכל יום אימון, בק"ג.'}
                      </p>
                    </>
                  )}
                </Card>
              </section>

              <section>
                <SectionHeader title="היסטוריית סטים" accent={color.accent} />
                <p
                  data-testid="exercise-range-totals"
                  className="mb-3 text-[13px] tabular-nums text-muted"
                >
                  {sessionsText(sessions.length)} ·{" "}
                  {totalsText(setMetrics(sessions.flatMap((s) => s.sets)))}
                </p>
                <ol className="space-y-3">
                  {sessions.slice(0, shown).map((session) => (
                    <SessionCard key={session.workoutId} session={session} />
                  ))}
                </ol>
                {sessions.length > shown && (
                  <Button
                    variant="secondary"
                    className="mt-3 w-full"
                    onClick={() => setShown(shown + PAGE)}
                  >
                    הצג אימונים קודמים
                  </Button>
                )}
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
