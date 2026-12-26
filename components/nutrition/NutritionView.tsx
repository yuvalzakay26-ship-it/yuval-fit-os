"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useIsClient } from "@/lib/active-workout-draft";
import { sumNutrition } from "@/lib/analytics";
import { addFoodHref, diaryDate, diaryHref } from "@/lib/diary";
import {
  addFoodLog,
  removeFoodLog,
  restoreFoodLog,
  useFoodLogs,
  useSettings,
} from "@/lib/fitness-store";
import type { FoodLog } from "@/lib/fitness-types";
import { repeatFoodLog } from "@/lib/nutrition-reuse";
import { saveOrRetry } from "@/lib/save-status";
import { useToday } from "@/lib/use-today";
import { addDaysISO, formatHebrewDate } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { ChevronIcon, PlusIcon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/useToast";
import { DiaryMeals } from "./DiaryMeals";
import { MacroSummary } from "./MacroSummary";
import { PhotoScanCard } from "./PhotoScanCard";

const DAY_BUTTON =
  "tap flex h-11 w-11 items-center justify-center rounded-xl text-foreground hover:bg-surface-2 disabled:opacity-30";

export function NutritionView({
  aiEnabled,
}: {
  /** Whether server-side AI is configured. Without it the photo card isn't shown. */
  aiEnabled: boolean;
}) {
  const logs = useFoodLogs();
  const settings = useSettings();
  const isClient = useIsClient();
  const { toast, showToast } = useToast();
  const today = useToday();
  // The page may be a stored copy made for another day, so the first render, which has to
  // match it, is always today's.
  const param = useSearchParams().get("date");
  const date = diaryDate(isClient ? param : null);
  const isToday = date === today;

  const entries = logs.filter((log) => log.date === date);
  const goTo = (day: string) => window.history.replaceState(null, "", diaryHref(day));

  const duplicate = (entry: FoodLog) => {
    const copy = repeatFoodLog(entry, date);
    saveOrRetry(`food-again:${entry.id}`, () => {
      if (!addFoodLog(copy)) return false;
      showToast(`${entry.foodName} נוסף שוב`, () => removeFoodLog(copy.id));
      return true;
    });
  };

  const remove = (id: string) => {
    const index = entries.findIndex((entry) => entry.id === id);
    const entry = entries[index];
    const nextId = entries[index + 1]?.id;
    if (!entry || !removeFoodLog(id)) return;
    showToast(`${entry.foodName} נמחק`, () => restoreFoodLog(entry, nextId));
  };

  return (
    <div className="space-y-3">
      <Card>
        <div className="-mx-4 -mt-4 mb-3 flex items-center justify-between border-b border-border px-1">
          {/* RTL: the past is on the right. */}
          <button
            type="button"
            aria-label="היום הקודם"
            onClick={() => goTo(addDaysISO(date, -1))}
            className={DAY_BUTTON}
          >
            <ChevronIcon className="h-5 w-5" />
          </button>
          <p aria-live="polite" className="text-[14px] font-bold text-foreground">
            {isToday ? "היום" : date === addDaysISO(today, -1) ? "אתמול" : ""}
            {/* The server's date may differ from the phone's. */}
            {isClient && (
              <span className={isToday || date === addDaysISO(today, -1) ? "ms-1.5 text-[12.5px] font-medium text-muted" : ""}>
                {formatHebrewDate(date)}
              </span>
            )}
          </p>
          <button
            type="button"
            aria-label="היום הבא"
            disabled={isToday}
            onClick={() => goTo(addDaysISO(date, 1))}
            className={DAY_BUTTON}
          >
            <ChevronIcon className="h-5 w-5 rotate-180" />
          </button>
        </div>
        <MacroSummary
          totals={sumNutrition(entries)}
          proteinGoal={settings.proteinGoal}
          calorieGoal={settings.calorieGoal}
        />
        <Link
          href={addFoodHref(date)}
          className="tap mt-3 flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[color:var(--accent-nutrition)] text-[14px] font-bold text-[color:var(--accent-contrast)]"
        >
          <PlusIcon className="h-[18px] w-[18px]" /> הוסף אוכל
        </Link>
      </Card>

      {entries.length > 0 ? (
        <DiaryMeals
          entries={entries}
          date={date}
          onDuplicate={duplicate}
          onDelete={remove}
        />
      ) : (
        <p className="py-8 text-center text-[13.5px] text-muted">
          {isToday ? "עדיין לא נרשם אוכל היום" : "לא נרשם אוכל בתאריך הזה"}
        </p>
      )}

      {aiEnabled && (
        <section className="space-y-3 pt-3">
          <PhotoScanCard
            date={date}
            hasRecents={logs.length > 0}
            onSaved={() => showToast("נוסף ליומן")}
          />
          <p className="text-center text-[12px] text-muted">
            <Link href="/ai-disclaimer" className="tap font-semibold text-accent underline">
              איך עובד חילוץ הערכים?
            </Link>
          </p>
        </section>
      )}

      {toast}
    </div>
  );
}
