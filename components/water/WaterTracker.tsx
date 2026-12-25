"use client";

import { useState } from "react";
import Link from "next/link";
import { resolveWaterPresets, waterForDate } from "@/lib/analytics";
import {
  logWater,
  removeWaterEntry,
  resetWaterDay,
  useSettings,
  useWaterLogs,
} from "@/lib/fitness-store";
import { DEFAULT_WATER_GOAL_ML } from "@/lib/fitness-types";
import { useToday } from "@/lib/use-today";
import { getWaterStatus } from "@/lib/water-status";
import { cn, formatLiters, parseOptionalNumber, todayISO } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Field";
import { EmptyState, PageHeader, SectionHeader } from "@/components/ui/PageHeader";
import {
  ChevronIcon,
  DropletIcon,
  PencilIcon,
  PlusWaterIcon,
  TrashIcon,
} from "@/components/ui/icons";
import { WaterGauge } from "./WaterGauge";
import { WaterGoalBanner } from "./WaterGoalBanner";
import { WaterPresetChips } from "./WaterPresetChips";
import { WATER_HELPER_COPY, waterStatusLine, waterStatusTheme } from "./water-copy";

const TIME_FORMAT = new Intl.DateTimeFormat("he-IL", {
  hour: "2-digit",
  minute: "2-digit",
});

function entryTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : TIME_FORMAT.format(date);
}

/**
 * Full-screen water tracking detail (route `/nutrition/water`). Premium gauge,
 * quick-add + custom amount, today's entries with per-entry delete, and a
 * confirm-gated "reset today". localStorage-only via the store.
 */
export function WaterTracker() {
  const logs = useWaterLogs();
  const settings = useSettings();
  const [customMl, setCustomMl] = useState("");
  const [confirmingReset, setConfirmingReset] = useState(false);

  const today = useToday();
  const goal = settings.waterGoalMl ?? DEFAULT_WATER_GOAL_ML;
  const presets = resolveWaterPresets(settings);
  const log = waterForDate(logs, today);
  const total = log?.totalMl ?? 0;
  const entries = log ? [...log.entries].reverse() : []; // newest first
  const reached = goal > 0 && total >= goal;
  const remaining = Math.max(0, goal - total);
  // Shared status theme tints the hero gauge + wash to match every other water
  // surface (blue → amber → rose) as the user goes over the goal.
  const { status } = getWaterStatus(total, goal);
  const theme = waterStatusTheme(status);

  // A drink always belongs to the moment it is added.
  const handleAdd = (ml: number) => logWater(todayISO(), ml);

  const handleCustomAdd = () => {
    const ml = parseOptionalNumber(customMl);
    if (ml && ml > 0) {
      if (logWater(todayISO(), Math.round(ml))) setCustomMl("");
    }
  };

  const handleReset = () => {
    resetWaterDay(today);
    setConfirmingReset(false);
  };

  return (
    <div>
      <Link
        href="/"
        className="tap mb-4 inline-flex items-center gap-1 text-[13px] font-semibold text-[color:var(--accent-water)]"
      >
        <ChevronIcon className="h-3.5 w-3.5 rotate-180" />
        היום
      </Link>

      <PageHeader
        title="מעקב מים"
        subtitle="כמה מים שתית היום"
        className="mb-4"
        action={
          // Reset is offered right here in the header — visible without
          // scrolling past today's entries. Only when there's something to clear.
          total > 0 ? (
            <button
              type="button"
              onClick={() => setConfirmingReset(true)}
              className="tap -m-1 flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-[12.5px] font-semibold text-faint hover:bg-surface-2 hover:text-red-500"
            >
              <TrashIcon className="h-3.5 w-3.5" />
              אפס את היום
            </button>
          ) : undefined
        }
      />

      {/* Hero gauge */}
      <Card
        variant="raised"
        className={cn(theme.module, theme.glow, "sheen relative overflow-hidden p-6")}
      >
        <div
          className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full opacity-60 blur-2xl"
          style={{ background: theme.glowBg }}
        />
        <div className="relative flex flex-col items-center text-center">
          <WaterGauge value={total} goal={goal} size={168} tintVars={theme.gaugeVars} />
          <p className="mt-4 text-[26px] font-extrabold leading-none tabular-nums text-foreground">
            {formatLiters(total)}
            <span className="text-[15px] font-semibold text-muted">
              {" "}
              / {formatLiters(goal)} ליטר
            </span>
          </p>
          <p className="mt-1.5 text-[13px] font-medium text-muted">
            {reached
              ? waterStatusLine(total, goal)
              : `נותרו ${formatLiters(remaining)} ליטר · ${waterStatusLine(total, goal)}`}
          </p>
        </div>
      </Card>

      {/* Goal completion / graduated over-goal banner. Renders nothing below the
          goal, so normal tracking is untouched; never blocks the controls. */}
      <WaterGoalBanner totalMl={total} goalMl={goal} className="mt-4" />

      {/* Quick add — the full personal preset set */}
      <section className="mt-6">
        <SectionHeader
          title="הוספה מהירה"
          action={
            <Link
              href="/nutrition/water/presets"
              className="tap -m-1 flex items-center gap-1 rounded-full px-2 py-1 text-[12px] font-semibold text-[color:var(--accent-water)]"
            >
              <PencilIcon className="h-3.5 w-3.5" />
              עריכת קיצורים
            </Link>
          }
        />
        <WaterPresetChips presets={presets} onAdd={handleAdd} columns={2} />

        {/* Custom amount */}
        <div className="mt-2.5 flex items-stretch gap-2">
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            placeholder='כמות אחרת (מ"ל)'
            aria-label='כמות מותאמת במ"ל'
            value={customMl}
            onChange={(e) => setCustomMl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleCustomAdd();
            }}
            className="flex-1"
          />
          <Button
            type="button"
            onClick={handleCustomAdd}
            disabled={!(parseOptionalNumber(customMl) ?? 0)}
            className="water-gradient shrink-0 shadow-glow-water"
            aria-label="הוסף כמות מותאמת"
          >
            <PlusWaterIcon className="h-5 w-5" />
            הוסף
          </Button>
        </div>
      </section>

      {/* Today's entries */}
      <section className="mt-6">
        <SectionHeader
          title={`רשומות היום${entries.length ? ` · ${entries.length}` : ""}`}
        />
        {entries.length === 0 ? (
          <EmptyState
            accent="var(--accent-water)"
            accentSoft="var(--accent-water-soft)"
            icon={<DropletIcon className="h-7 w-7" />}
            title="עדיין לא נרשמו מים היום"
            description={WATER_HELPER_COPY}
          />
        ) : (
          <div className="space-y-2.5">
            {entries.map((entry) => (
              <Card key={entry.id} className="flex items-center gap-3 p-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[color:var(--accent-water-soft)] text-[color:var(--accent-water)]">
                  <DropletIcon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-bold text-foreground">
                    {entry.amountMl} {`מ"ל`}
                  </p>
                  {entryTime(entry.createdAt) && (
                    <p className="text-[12px] text-muted">
                      {entryTime(entry.createdAt)}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeWaterEntry(today, entry.id)}
                  className="tap -m-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-faint hover:bg-surface-2 hover:text-red-500"
                  aria-label="מחיקת רשומה"
                >
                  <TrashIcon className="h-[18px] w-[18px]" />
                </button>
              </Card>
            ))}
          </div>
        )}
      </section>

      <p className="mt-6 text-center text-[12px] leading-relaxed text-faint">
        {WATER_HELPER_COPY}
      </p>

      {/* Confirm-gated reset. Clears today's entries only — goal, presets and
          settings are untouched. resetWaterDay re-arms the celebration so
          reaching the goal again later still celebrates. */}
      <ConfirmDialog
        open={confirmingReset}
        title="לאפס את שתיית המים של היום?"
        description="הפעולה תמחק את רישומי המים של היום בלבד. יעד המים והקיצורים יישארו ללא שינוי."
        confirmLabel="אפס"
        cancelLabel="ביטול"
        tone="danger"
        onConfirm={handleReset}
        onCancel={() => setConfirmingReset(false)}
      />
    </div>
  );
}
