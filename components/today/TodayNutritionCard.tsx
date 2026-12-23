"use client";

import Link from "next/link";
import { sumNutrition, todaysFoodLogs } from "@/lib/analytics";
import { useFoodLogs, useSettings } from "@/lib/fitness-store";
import { MacroSummary } from "@/components/nutrition/MacroSummary";
import { Card, CardHeader } from "@/components/ui/Card";
import { AppleIcon, PlusIcon } from "@/components/ui/icons";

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
      <div className="mt-2">
        <MacroSummary totals={totals} calorieGoal={calorieGoal} proteinGoal={proteinGoal} />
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
