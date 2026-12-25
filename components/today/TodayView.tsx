"use client";

import { useIsClient } from "@/lib/active-workout-draft";
import { useToday } from "@/lib/use-today";
import { formatHebrewDate, hebrewGreeting } from "@/lib/utils";
import { SupplementsCard } from "@/components/supplements/SupplementsCard";
import { WaterCard } from "@/components/water/WaterCard";
import { BackupReminderRow } from "./BackupReminderRow";
import { TodayNutritionCard } from "./TodayNutritionCard";
import { TodayWorkoutCard } from "./TodayWorkoutCard";

/**
 * Today: one compact card per daily habit, each owning both its status and its
 * action, so nothing on the page repeats. Everything else (gym attendance,
 * progress, learn) lives in its own screen. See docs/TODAY_DASHBOARD.md.
 */
export function TodayView() {
  // The page is prerendered, so the date and greeting must come from the
  // visitor's clock after hydration, never from the build machine's.
  const isClient = useIsClient();
  // Also re-renders the cards, which all show the current day.
  const today = useToday();

  return (
    <div className="space-y-3">
      <div className="pb-1">
        <h1 className="text-[22px] font-extrabold leading-tight tracking-tight text-foreground">
          {isClient ? `${hebrewGreeting()}, יובל` : "\u00a0"}
        </h1>
        <p className="mt-0.5 text-[13px] text-muted">
          {isClient ? formatHebrewDate(today) : "\u00a0"}
        </p>
      </div>

      <TodayNutritionCard />
      <TodayWorkoutCard />
      <WaterCard />
      <SupplementsCard />
      <BackupReminderRow />
    </div>
  );
}
