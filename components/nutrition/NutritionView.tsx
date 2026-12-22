"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useIsClient } from "@/lib/active-workout-draft";
import { sumNutrition } from "@/lib/analytics";
import { addFoodHref, diaryDate, diaryHref } from "@/lib/diary";
import { addFoodLog, removeFoodLog, useFoodLogs, useSettings } from "@/lib/fitness-store";
import { repeatFoodLog } from "@/lib/nutrition-reuse";
import type { FoodLog } from "@/lib/fitness-types";
import type { FoodCategory } from "@/lib/food-library";
import { Card } from "@/components/ui/Card";
import { EmptyState, SectionHeader } from "@/components/ui/PageHeader";
import {
  AppleIcon,
  CheckIcon,
  ChevronIcon,
  PlusIcon,
  TrashIcon,
} from "@/components/ui/icons";
import { WaterCard } from "@/components/water/WaterCard";
import { SupplementsCard } from "@/components/supplements/SupplementsCard";
import { FoodImage } from "./FoodImage";
import { MacroSummary } from "./MacroSummary";
import { PhotoScanCard, PhotoScanCardDisabled } from "./PhotoScanCard";
import { ProteinCalculator } from "./ProteinCalculator";
import { addDaysISO, formatHebrewDate, todayISO } from "@/lib/utils";
import { MEAL_TYPE_LABELS } from "./nutrition-labels";

export function NutritionView({
  aiEnabled,
  showSetupHint = false,
}: {
  /** Whether server-side AI is configured — gates active vs coming-soon scan card. */
  aiEnabled: boolean;
  /** Dev/admin-only "feature ready, no key yet" helper on the disabled card. */
  showSetupHint?: boolean;
}) {
  const logs = useFoodLogs();
  const settings = useSettings();
  const isClient = useIsClient();
  const today = todayISO();
  const date = diaryDate(useSearchParams().get("date"));
  const isToday = date === today;

  const entries = logs.filter((log) => log.date === date);
  const totals = sumNutrition(entries);
  const goTo = (day: string) => window.history.replaceState(null, "", diaryHref(day));

  // Calm, transient success feedback for "הוסף שוב" and photo saves. One small
  // toast, announced politely, auto-dismissed; component-local only.
  const [flash, setFlash] = useState<string | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (flashTimer.current) clearTimeout(flashTimer.current);
  }, []);

  const showFlash = useCallback((message: string) => {
    setFlash(message);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 2200);
  }, []);

  const addAgain = (entry: FoodLog) => {
    addFoodLog(repeatFoodLog(entry, date));
    showFlash("נוסף ליומן");
  };

  const handleDelete = (id: string) => removeFoodLog(id);

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div className="flex items-center justify-between rounded-2xl border border-border bg-surface shadow-soft">
          {/* RTL: the past is on the right. */}
          <button
            type="button"
            aria-label="היום הקודם"
            onClick={() => goTo(addDaysISO(date, -1))}
            className="tap flex h-11 w-11 items-center justify-center rounded-xl text-foreground hover:bg-surface-2 disabled:opacity-30"
          >
            <ChevronIcon className="h-5 w-5" />
          </button>
          <div aria-live="polite" className="text-center">
            <h2 className="text-[14.5px] font-bold leading-tight text-foreground">
              {isToday
                ? "תזונה היום"
                : date === addDaysISO(today, -1)
                  ? "אתמול"
                  : formatHebrewDate(date)}
            </h2>
            {isToday ? (
              // The server's date may differ from the phone's.
              <p className="text-[12px] text-muted">{isClient ? formatHebrewDate(date) : "\u00a0"}</p>
            ) : (
              <button
                type="button"
                onClick={() => goTo(today)}
                className="tap text-[12px] font-semibold text-[color:var(--accent-nutrition)]"
              >
                חזרה להיום
              </button>
            )}
          </div>
          <button
            type="button"
            aria-label="היום הבא"
            disabled={isToday}
            onClick={() => goTo(addDaysISO(date, 1))}
            className="tap flex h-11 w-11 items-center justify-center rounded-xl text-foreground hover:bg-surface-2 disabled:opacity-30"
          >
            <ChevronIcon className="h-5 w-5 rotate-180" />
          </button>
        </div>
        <MacroSummary
          totals={totals}
          proteinGoal={settings.proteinGoal}
          calorieGoal={settings.calorieGoal}
          isToday={isToday}
        />
        <Link
          href={addFoodHref(date)}
          className="tap nutrition-gradient flex h-12 items-center justify-center gap-1.5 rounded-2xl text-[15px] font-bold text-[color:var(--accent-contrast)] shadow-glow-nutrition"
        >
          <PlusIcon className="h-5 w-5" /> הוסף אוכל
        </Link>
      </section>

      <section>
        <SectionHeader
          title={`${isToday ? "יומן האוכל של היום" : "יומן האוכל"}${entries.length ? ` · ${entries.length}` : ""}`}
          accent="var(--accent-nutrition)"
        />
        {entries.length === 0 ? (
          <EmptyState
            accent="var(--accent-nutrition)"
            accentSoft="var(--accent-nutrition-soft)"
            icon={<AppleIcon className="h-7 w-7" />}
            title={isToday ? "עדיין לא נרשם אוכל היום" : "לא נרשם אוכל בתאריך הזה"}
          />
        ) : (
          <div className="space-y-2.5">
            {entries.map((log) => (
              <Card key={log.id} className="flex items-center gap-1.5 p-2.5">
                <Link
                  href={addFoodHref(date, { edit: log.id })}
                  aria-label={`עריכה — ${log.foodName}`}
                  className="tap flex min-w-0 flex-1 items-center gap-3"
                >
                  {log.imagePath && (
                    <FoodImage
                      imagePath={log.imagePath}
                      alt={log.foodName}
                      category={(log.category || "other") as FoodCategory}
                      label=""
                      sizes="44px"
                      className="h-11 w-11 shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-bold text-foreground">{log.foodName}</p>
                    <p className="truncate text-[12px] text-faint">
                      {MEAL_TYPE_LABELS[log.mealType]}
                      {log.quantityText ? ` · ${log.quantityText}` : ""}
                    </p>
                    <p className="text-[12px] text-muted">
                      <span className="font-semibold text-[color:var(--accent-nutrition)]">
                        {Math.round(log.protein)}ג
                      </span>{" "}
                      חלבון · {Math.round(log.carbs)}ג פחמ׳ · {Math.round(log.fat)}ג שומן
                      {log.calories ? ` · ${Math.round(log.calories)} קל׳` : ""}
                    </p>
                  </div>
                </Link>
                <button
                  onClick={() => addAgain(log)}
                  className="tap flex h-11 w-10 shrink-0 items-center justify-center rounded-xl text-[color:var(--accent-nutrition)] hover:bg-surface-2"
                  aria-label={`הוסף שוב — ${log.foodName}`}
                >
                  <PlusIcon className="h-5 w-5" />
                </button>
                <button
                  onClick={() => handleDelete(log.id)}
                  className="tap flex h-11 w-10 shrink-0 items-center justify-center rounded-xl text-faint hover:bg-surface-2 hover:text-red-500"
                  aria-label="מחיקת פריט"
                >
                  <TrashIcon className="h-[18px] w-[18px]" />
                </button>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Water + supplements, subordinate to food logging. */}
      <section>
        <SectionHeader title="מעקבים נוספים" />
        <div className="space-y-3">
          <WaterCard title="מעקב מים" />
          <SupplementsCard />
        </div>
      </section>

      <section>
        <SectionHeader title="כלים נוספים" />
        <div className="space-y-3">
          <ProteinCalculator defaultOpen={false} showArticleLink />
          {aiEnabled ? (
            <>
              <PhotoScanCard
                date={date}
                hasRecents={logs.length > 0}
                onSaved={() => showFlash("נוסף ליומן")}
              />
              <p className="text-center text-[12px] text-muted">
                <Link href="/ai-disclaimer" className="tap font-semibold text-accent underline">
                  איך עובד חילוץ הערכים?
                </Link>
              </p>
            </>
          ) : (
            <PhotoScanCardDisabled showSetupHint={showSetupHint} />
          )}
        </div>
      </section>

      {/* Calm transient confirmation. Fixed above the bottom nav, announced
          politely. Presentation only — no data is stored here. */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4"
        style={{ bottom: "calc(env(safe-area-inset-bottom) + 84px)" }}
      >
        {flash && (
          <div className="animate-fade-up flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-[13px] font-semibold text-foreground shadow-soft">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[color:var(--accent-nutrition-soft)] text-[color:var(--accent-nutrition)]">
              <CheckIcon className="h-3 w-3" />
            </span>
            {flash}
          </div>
        )}
      </div>
    </div>
  );
}
