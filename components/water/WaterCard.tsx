"use client";

import {
  resolveWaterPresets,
  TODAY_WATER_PRESET_COUNT,
  todaysWaterMl,
} from "@/lib/analytics";
import { logWater, useSettings, useWaterLogs } from "@/lib/fitness-store";
import { DEFAULT_WATER_GOAL_ML } from "@/lib/fitness-types";
import { getWaterStatus } from "@/lib/water-status";
import { formatLiters, todayISO } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/Card";
import { DropletIcon } from "@/components/ui/icons";
import { WaterGauge } from "./WaterGauge";
import { WaterGoalBanner } from "./WaterGoalBanner";
import { WaterPresetChips } from "./WaterPresetChips";
import { waterStatusLine, waterStatusTheme } from "./water-copy";

/** Today's water: progress, over-goal copy, quick add, and a link to the full screen. */
export function WaterCard() {
  const logs = useWaterLogs();
  const settings = useSettings();

  const goal = settings.waterGoalMl ?? DEFAULT_WATER_GOAL_ML;
  const total = todaysWaterMl(logs);
  // Only the leading "most useful" presets.
  const presets = resolveWaterPresets(settings).slice(0, TODAY_WATER_PRESET_COUNT);
  const { status } = getWaterStatus(total, goal);
  const theme = waterStatusTheme(status);
  const showBanner = status === "attention" || status === "caution";

  const handleAdd = (ml: number) => logWater(todayISO(), ml);

  return (
    <Card>
      <CardHeader
        icon={<DropletIcon className="h-[18px] w-[18px]" />}
        title="מים"
        accent="var(--accent-water)"
        href="/nutrition/water"
        linkLabel="פתח מעקב מים"
      />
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
    </Card>
  );
}
