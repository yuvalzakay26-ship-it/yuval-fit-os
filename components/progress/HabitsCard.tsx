"use client";

import Link from "next/link";
import {
  supplementDaySummary,
  supplementDaysLoggedThisWeek,
  todaysWaterMl,
  weeklyWaterAverageMl,
} from "@/lib/analytics";
import {
  useCurrentBodyWeight,
  useFoodLogs,
  useSupplementLogs,
  useSupplements,
  useWaterLogs,
} from "@/lib/fitness-store";
import {
  formatDuration,
  getGymVisitStats,
  useGymVisits,
  visitWorkoutSummary,
} from "@/lib/gym-attendance";
import { nutritionTrend } from "@/lib/nutrition-trends";
import { usePersonalProfile } from "@/lib/personal-profile";
import { weeklyActivity, type ActivityDay } from "@/lib/progress-insights";
import type { ProgressRange } from "@/lib/progress-trends";
import { formatHebrewDate, formatLiters, toISODate, todayISO } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import {
  AppleIcon,
  DoorEnterIcon,
  DropletIcon,
  FigureIcon,
  PillIcon,
} from "@/components/ui/icons";
import { dayMonth, span } from "./period";

/** Sunday to Saturday: filled = logged, dashed = still ahead. */
function WeekDots({ days, count, color }: { days: ActivityDay[]; count: number; color: string }) {
  return (
    <span
      role="img"
      aria-label={`${count} ימים עם תיעוד השבוע`}
      className="flex shrink-0 gap-1"
    >
      {days.map((day) => (
        <span
          key={day.iso}
          className={`h-2.5 w-2.5 rounded-full border ${
            day.state === "future"
              ? "border-dashed border-border-strong"
              : "border-border-strong bg-surface-2"
          }`}
          style={
            day.state === "done" ? { background: color, borderColor: color } : undefined
          }
        />
      ))}
    </span>
  );
}

function Row({
  icon,
  accent,
  title,
  extra,
  children,
}: {
  icon: React.ReactNode;
  /** Name of the `--accent-*` token. */
  accent: string;
  title: string;
  extra?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
        style={{ background: `var(--accent-${accent}-soft)`, color: `var(--accent-${accent})` }}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13.5px] font-bold text-foreground">{title}</h3>
          {extra}
        </div>
        <p className="mt-0.5 text-[12px] leading-relaxed tabular-nums text-muted">{children}</p>
      </div>
    </li>
  );
}

const ICON = "h-[18px] w-[18px]";

/** Everything tracked besides workouts, one row each. `range` is the nutrition trend's. */
export function HabitsCard({ range }: { range: ProgressRange }) {
  const foodLogs = useFoodLogs();
  const waterLogs = useWaterLogs();
  const supplements = useSupplements();
  const supplementLogs = useSupplementLogs();
  const visits = useGymVisits();
  const profile = usePersonalProfile();
  const weight = useCurrentBodyWeight();

  const [, water, food] = weeklyActivity([], foodLogs, waterLogs);
  const waterAverage = weeklyWaterAverageMl(waterLogs);
  // The same average as in the nutrition trend above, for the same period.
  const nutrition = nutritionTrend(foodLogs, range);
  const protein = nutrition.averages.protein;
  const period = span({ start: nutrition.start, end: todayISO() });
  const taken = supplementDaySummary(supplements, supplementLogs, todayISO());
  const gym = getGymVisitStats(visits);
  const lastVisit = gym.lastVisit && visitWorkoutSummary(gym.lastVisit);
  const height = profile?.heightCm;

  return (
    <Card data-testid="progress-habits" className="p-4">
      <ul className="divide-y divide-border">
        <Row
          icon={<DropletIcon className={ICON} />}
          accent="water"
          title="מים"
          extra={<WeekDots days={water.days} count={water.count} color="var(--accent-water)" />}
        >
          {waterAverage === null
            ? "לא נרשמו מים השבוע"
            : `היום ${formatLiters(todaysWaterMl(waterLogs))} ליטר · ממוצע השבוע ${formatLiters(waterAverage)} ליטר ליום מתועד`}
        </Row>
        <Row
          icon={<AppleIcon className={ICON} />}
          accent="nutrition"
          title="תזונה"
          extra={<WeekDots days={food.days} count={food.count} color="var(--accent-nutrition)" />}
        >
          {foodLogs.length === 0
            ? "עדיין לא נרשמו ארוחות"
            : protein === null
              ? `אין עדיין ממוצע חלבון ל־${period}`
              : `ממוצע ${Math.round(protein)} גרם חלבון ליום מתועד, ${period}`}
        </Row>
        {supplements.length > 0 && (
          <Row icon={<PillIcon className={ICON} />} accent="supplement" title="תוספים">
            {`היום ${taken.taken} מתוך ${taken.active} · ${supplementDaysLoggedThisWeek(supplementLogs)} ימים עם תיעוד השבוע`}
          </Row>
        )}
        {gym.lastVisit && (
          <Row icon={<DoorEnterIcon className={ICON} />} accent="energy" title="נוכחות במכון">
            {`ביקורים השבוע: ${gym.visitsThisWeek} · זמן השבוע: ${formatDuration(gym.totalMsThisWeek)} שעות`}
            {gym.averageMs !== null && ` · משך ממוצע: ${formatDuration(gym.averageMs)} שעות`}
            <br />
            {`ביקור אחרון: ${formatHebrewDate(toISODate(new Date(gym.lastVisit.startedAt)))}`}
            {lastVisit &&
              lastVisit.count > 0 &&
              ` · ${lastVisit.count === 1 ? lastVisit.primaryTitle : `${lastVisit.count} אימונים`}`}
          </Row>
        )}
        <Row
          icon={<FigureIcon className={ICON} />}
          accent="learn"
          title="מדדי גוף"
          extra={
            <Link
              href="/measurements"
              className="tap -my-3 flex h-11 shrink-0 items-center text-[13px] font-semibold text-accent"
            >
              כל המדידות
            </Link>
          }
        >
          {[
            weight && `משקל ${weight.kg} ק"ג${weight.date ? ` (${dayMonth(weight.date)})` : ""}`,
            height && `גובה ${height} ס"מ`,
          ]
            .filter(Boolean)
            .join(" · ") || "עדיין לא נרשמו"}
        </Row>
      </ul>
    </Card>
  );
}
