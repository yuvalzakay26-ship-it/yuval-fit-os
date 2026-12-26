import type { WeightPoint } from "@/lib/exercise-history";
import { formatSet } from "@/lib/utils";
import { DateChart } from "@/components/ui/DateChart";

/** Heaviest completed set per training day. The set list below it is its table view. */
export function WeightChart({ points, color }: { points: WeightPoint[]; color: string }) {
  return (
    <DateChart
      testId="weight-chart"
      name="התקדמות במשקל, לפי תאריך"
      color={color}
      gapDays={28}
      points={points.map((p) => ({ date: p.date, value: p.weightKg, label: formatSet(p) }))}
    />
  );
}
