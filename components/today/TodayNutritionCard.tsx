"use client";

import Link from "next/link";
import { sumNutrition, todaysFoodLogs } from "@/lib/analytics";
import { useFoodLogs, useSettings } from "@/lib/fitness-store";
import { Card, CardHeader } from "@/components/ui/Card";
import { AppleIcon, PlusIcon } from "@/components/ui/icons";

/** "נותרו X" up to the goal, "X מעל היעד" past it. */
function remainingLabel(value: number, goal: number, unit: string): string {
  const diff = Math.round(goal) - Math.round(value);
  if (diff > 0) return `נותרו ${diff.toLocaleString("he-IL")} ${unit}`;
  if (diff === 0) return "היעד הושלם";
  return `${Math.abs(diff).toLocaleString("he-IL")} ${unit} מעל היעד`;
}

function GoalTrack({ value, goal }: { value: number; goal: number }) {
  const pct = Math.min(100, Math.round((value / goal) * 100));
  return (
    <div
      className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2"
      aria-hidden="true"
    >
      <div
        className="h-full rounded-full bg-[color:var(--accent-nutrition)] transition-[width] duration-500"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function Macro({
  label,
  value,
  goal,
}: {
  label: string;
  value: number;
  /** Only protein has a user-set goal today; carbs and fat show intake only. */
  goal?: number;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[12px] text-muted">{label}</p>
      <p className="mt-0.5 text-[16px] font-bold leading-tight tabular-nums text-foreground">
        {Math.round(value)} <span className="text-[12px] font-medium">ג׳</span>
      </p>
      {goal ? (
        <p className="mt-0.5 text-[11.5px] leading-tight text-muted">
          {remainingLabel(value, goal, "ג׳")}
        </p>
      ) : null}
    </div>
  );
}

/** Today's intake against the user's own goals, plus the food-logging action. */
export function TodayNutritionCard() {
  const totals = sumNutrition(todaysFoodLogs(useFoodLogs()));
  const { calorieGoal, proteinGoal } = useSettings();

  return (
    <Card>
      <CardHeader
        icon={<AppleIcon className="h-[18px] w-[18px]" />}
        title="תזונה"
        accent="var(--accent-nutrition)"
        href="/nutrition"
        linkLabel="פתח תזונה"
      />

      <div className="mt-2 flex items-baseline justify-between gap-3">
        <p className="text-[13px] text-muted">
          <span className="text-[26px] font-extrabold leading-none tabular-nums text-foreground">
            {Math.round(totals.calories).toLocaleString("he-IL")}
          </span>{" "}
          {calorieGoal ? `מתוך ${calorieGoal.toLocaleString("he-IL")} ` : ""}
          קלוריות
        </p>
        {calorieGoal ? (
          <p className="shrink-0 text-[13px] font-semibold text-foreground">
            {remainingLabel(totals.calories, calorieGoal, "קל׳")}
          </p>
        ) : null}
      </div>
      {calorieGoal ? (
        <GoalTrack value={totals.calories} goal={calorieGoal} />
      ) : null}

      <div className="mt-3 grid grid-cols-3 gap-3">
        <Macro label="חלבון" value={totals.protein} goal={proteinGoal} />
        <Macro label="פחמימות" value={totals.carbs} />
        <Macro label="שומן" value={totals.fat} />
      </div>

      <Link
        href="/nutrition/add"
        className="tap mt-3 flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[color:var(--accent-nutrition)] text-[14px] font-bold text-[color:var(--accent-contrast)]"
      >
        <PlusIcon className="h-[18px] w-[18px]" /> הוסף אוכל
      </Link>
    </Card>
  );
}
