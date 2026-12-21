"use client";

import { useState } from "react";
import Link from "next/link";
import {
  resolveWaterPresets,
  TODAY_WATER_PRESET_COUNT,
  todaysWaterMl,
} from "@/lib/analytics";
import {
  logWater,
  resetWaterDay,
  useSettings,
  useWaterLogs,
} from "@/lib/fitness-store";
import { DEFAULT_WATER_GOAL_ML } from "@/lib/fitness-types";
import { getWaterStatus } from "@/lib/water-status";
import { cn, formatLiters, todayISO } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ChevronIcon, DropletIcon, TrashIcon } from "@/components/ui/icons";
import { WaterGauge } from "./WaterGauge";
import { WaterGoalBanner } from "./WaterGoalBanner";
import { WaterPresetChips } from "./WaterPresetChips";
import { waterStatusLine, waterStatusTheme } from "./water-copy";

/**
 * Compact hydration card shared by Today and Nutrition. Shows the gauge, a
 * litres-of-goal line, a calm status copy, the quick-add row, and a link into
 * the full water screen. Reads/writes today's log directly through the store.
 */
export function WaterCard({
  title = "מים היום",
  compact = false,
}: {
  title?: string;
  /** Flatter, shorter dashboard layout over the same data and actions. */
  compact?: boolean;
}) {
  const logs = useWaterLogs();
  const settings = useSettings();
  const [confirmingReset, setConfirmingReset] = useState(false);

  const goal = settings.waterGoalMl ?? DEFAULT_WATER_GOAL_ML;
  const total = todaysWaterMl(logs);
  // Keep Today compact: only the leading "most useful" presets.
  const presets = resolveWaterPresets(settings).slice(0, TODAY_WATER_PRESET_COUNT);

  // Shared status drives the colour of the whole card so Today/Nutrition shift
  // from blue → amber → rose alongside the detail screen (no longer always blue
  // once the user is over the goal). See lib/water-status.ts.
  const { status } = getWaterStatus(total, goal);
  const theme = waterStatusTheme(status);
  // Surface the careful over-goal copy (incl. the non-medical caution line) right
  // here, so the warning is visible without opening /nutrition/water.
  const showBanner = status === "attention" || status === "caution";
  const lineEmphasised = status === "attention" || status === "caution";

  const handleAdd = (ml: number) => logWater(todayISO(), ml);

  const handleReset = () => {
    resetWaterDay(todayISO());
    setConfirmingReset(false);
  };

  // Same confirm + reset path as the water detail screen — clears today's
  // entries only; goal, presets and settings stay unchanged.
  const resetDialog = (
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
  );

  if (compact) {
    return (
      <Card>
        <CardHeader
          icon={<DropletIcon className="h-[18px] w-[18px]" />}
          title={title}
          accent="var(--accent-water)"
          href="/nutrition/water"
          linkLabel="פתח מעקב מים"
        >
          {total > 0 && (
            <button
              type="button"
              onClick={() => setConfirmingReset(true)}
              aria-label="אפס את שתיית המים של היום"
              className="tap -my-2.5 h-10 px-2 text-[12.5px] font-medium text-muted hover:text-red-500"
            >
              אפס
            </button>
          )}
        </CardHeader>
        <div className="mt-2 flex items-center gap-3">
          <WaterGauge value={total} goal={goal} size={56} tintVars={theme.gaugeVars} />
          <div className="min-w-0">
            <p className="text-[13px] text-muted">
              <span className="text-[20px] font-extrabold leading-none tabular-nums text-foreground">
                {formatLiters(total)}
              </span>{" "}
              מתוך {formatLiters(goal)} ליטר
            </p>
            {!showBanner && total >= goal && (
              <p className="mt-0.5 text-[12.5px] text-muted">
                {waterStatusLine(total, goal)}
              </p>
            )}
          </div>
        </div>
        {showBanner && (
          <WaterGoalBanner totalMl={total} goalMl={goal} compact className="mt-3" />
        )}
        <WaterPresetChips presets={presets} onAdd={handleAdd} compact className="mt-3" />
        {resetDialog}
      </Card>
    );
  }

  return (
    <Card className={cn(theme.module, theme.glow, "sheen relative overflow-hidden p-4")}>
      <div
        className="pointer-events-none absolute -left-10 -top-12 h-32 w-32 rounded-full opacity-60 blur-2xl"
        style={{ background: theme.glowBg }}
      />
      <div className="relative flex items-center gap-4">
        <WaterGauge value={total} goal={goal} size={78} tintVars={theme.gaugeVars} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className={cn("text-[11px] font-semibold uppercase tracking-wide", theme.accentText)}>
              {title}
            </p>
            <div className="flex shrink-0 items-center gap-1">
              {/* Reset today's water — small, quiet, only when there's intake to
                  clear, so it never competes with the quick-add buttons below. */}
              {total > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmingReset(true)}
                  aria-label="אפס את שתיית המים של היום"
                  className="tap -m-1 flex items-center gap-0.5 rounded-full px-2 py-1 text-[12px] font-semibold text-faint hover:text-red-500"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                  אפס
                </button>
              )}
              <Link
                href="/nutrition/water"
                aria-label="פתח מעקב מים"
                className={cn(
                  "tap -m-1 flex items-center gap-0.5 rounded-full px-2 py-1 text-[12px] font-semibold",
                  theme.chip,
                )}
              >
                פתח
                <ChevronIcon className="h-3.5 w-3.5 rotate-180" />
              </Link>
            </div>
          </div>
          <p className="mt-0.5 text-[15px] font-bold leading-tight text-foreground">
            {formatLiters(total)} ליטר{" "}
            <span className="text-[13px] font-medium text-muted">
              מתוך {formatLiters(goal)} ליטר
            </span>
          </p>
          <p className={cn("mt-0.5 text-[12px]", lineEmphasised ? cn("font-semibold", theme.accentText) : "text-muted")}>
            {waterStatusLine(total, goal)}
          </p>
        </div>
      </div>

      {showBanner && (
        <WaterGoalBanner totalMl={total} goalMl={goal} compact className="relative mt-3.5" />
      )}

      <WaterPresetChips
        presets={presets}
        onAdd={handleAdd}
        className="relative mt-3.5"
      />

      {resetDialog}
    </Card>
  );
}
