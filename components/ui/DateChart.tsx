import { chartTicks } from "@/lib/chart";
import { formatHebrewDate } from "@/lib/utils";
import { AreaChart } from "./AreaChart";

const dayNumber = (iso: string) => {
  const [year, month, day] = iso.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
};

function shortDate(iso: string, withYear: boolean): string {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day}.${month}${withYear ? `.${String(year).slice(2)}` : ""}`;
}

/** An area chart of values on single days, spaced by date. The axis fits the values. */
export function DateChart({
  points,
  gapDays,
  color,
  name,
  testId,
}: {
  /** Oldest first, one per day, at least one. `label` is the value in words. */
  points: Array<{ date: string; value: number; label: string }>;
  /** Days further apart than this are not connected. */
  gapDays: number;
  color: string;
  /** Accessible name. */
  name: string;
  testId: string;
}) {
  const oldest = points[0].date;
  const newest = points[points.length - 1].date;
  const days = dayNumber(newest) - dayNumber(oldest);
  const position = (date: string) =>
    days === 0 ? 0.5 : (dayNumber(date) - dayNumber(oldest)) / days;
  const values = points.map((p) => p.value);
  const withYear = oldest.slice(0, 4) !== newest.slice(0, 4);
  const areaPoints = points.map((p, i) => ({
    position: position(p.date),
    value: p.value,
    gap: i > 0 && dayNumber(p.date) - dayNumber(points[i - 1].date) > gapDays,
    tooltip: { value: p.label, when: `${formatHebrewDate(p.date)} ${p.date.slice(0, 4)}` },
  }));

  return (
    <>
      <AreaChart
        testId={testId}
        name={name}
        color={color}
        points={areaPoints}
        ticks={chartTicks(Math.min(...values), Math.max(...values))}
        labels={[...new Set([oldest, newest])].map((date) => ({
          position: position(date),
          text: shortDate(date, withYear),
        }))}
      />
      {areaPoints.some((p) => p.gap) && (
        <p className="mt-2 text-[11.5px] text-muted">
          הקו נקטע בהפסקות של יותר מ־{gapDays / 7} שבועות.
        </p>
      )}
    </>
  );
}
