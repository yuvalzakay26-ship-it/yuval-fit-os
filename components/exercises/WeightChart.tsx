import { chartTicks } from "@/lib/chart";
import type { WeightPoint } from "@/lib/exercise-history";
import { formatHebrewDate, formatSet } from "@/lib/utils";
import { AreaChart } from "@/components/ui/AreaChart";

/** Training days further apart than this are not connected. */
const GAP_DAYS = 28;

const dayNumber = (iso: string) => {
  const [year, month, day] = iso.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
};

function shortDate(iso: string, withYear: boolean): string {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day}.${month}${withYear ? `.${String(year).slice(2)}` : ""}`;
}

/** Heaviest completed set per training day. The set list below it is its table view. */
export function WeightChart({ points, color }: { points: WeightPoint[]; color: string }) {
  const oldest = points[0].date;
  const newest = points[points.length - 1].date;
  const days = dayNumber(newest) - dayNumber(oldest);
  const position = (date: string) =>
    days === 0 ? 0.5 : (dayNumber(date) - dayNumber(oldest)) / days;
  const weights = points.map((p) => p.weightKg);
  const withYear = oldest.slice(0, 4) !== newest.slice(0, 4);
  const areaPoints = points.map((p, i) => ({
    position: position(p.date),
    value: p.weightKg,
    gap: i > 0 && dayNumber(p.date) - dayNumber(points[i - 1].date) > GAP_DAYS,
    tooltip: { value: formatSet(p), when: `${formatHebrewDate(p.date)} ${p.date.slice(0, 4)}` },
  }));

  return (
    <>
      <AreaChart
        testId="weight-chart"
        name="התקדמות במשקל, לפי תאריך"
        color={color}
        points={areaPoints}
        ticks={chartTicks(Math.min(...weights), Math.max(...weights))}
        labels={[...new Set([oldest, newest])].map((date) => ({
          position: position(date),
          text: shortDate(date, withYear),
        }))}
      />
      {areaPoints.some((p) => p.gap) && (
        <p className="mt-2 text-[11.5px] text-muted">הקו נקטע בהפסקות של יותר מ־4 שבועות.</p>
      )}
    </>
  );
}
