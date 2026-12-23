import { chartTicks } from "@/lib/chart";
import type { TrendStep } from "@/lib/progress-trends";
import { AreaChart } from "@/components/ui/AreaChart";

const WEEKDAYS = ["א", "ב", "ג", "ד", "ה", "ו", "ש"];

function axisLabel(iso: string, step: TrendStep, weekdays: boolean): string {
  const [year, month, day] = iso.split("-").map(Number);
  if (weekdays) return WEEKDAYS[new Date(year, month - 1, day).getDay()];
  if (step === "day" || step === "week") return `${day}.${month}`;
  return step === "month" ? `${month}.${String(year).slice(2)}` : String(year);
}

/** One metric over time. Periods without data have no point; they are not zero. */
export function TrendChart<T extends { start: string; open: boolean }>({
  testId = "trend-chart",
  buckets,
  value,
  step,
  integer,
  color,
  name,
  describe,
}: {
  testId?: string;
  buckets: T[];
  /** Null when there is no data. At least one bucket must have some. */
  value: (bucket: T) => number | null;
  step: TrendStep;
  /** Whole numbers on the value axis. */
  integer: boolean;
  color: string;
  /** Accessible name. */
  name: string;
  describe: (bucket: T) => { value: string; when: string };
}) {
  const position = (i: number) => (i + 0.5) / buckets.length;
  const points = buckets.flatMap((bucket, i) => {
    const current = value(bucket);
    return current === null
      ? []
      : [
          {
            position: position(i),
            value: current,
            gap: i > 0 && value(buckets[i - 1]) === null,
            open: bucket.open,
            tooltip: describe(bucket),
          },
        ];
  });
  const weekdays = step === "day" && buckets.length <= 7;
  const labelEvery = Math.ceil(buckets.length / (weekdays ? 7 : 5));

  return (
    <AreaChart
      testId={testId}
      name={name}
      color={color}
      points={points}
      ticks={chartTicks(0, Math.max(...points.map((p) => p.value)), integer)}
      labels={buckets.flatMap((bucket, i) =>
        i % labelEvery === 0
          ? [{ position: position(i), text: axisLabel(bucket.start, step, weekdays) }]
          : [],
      )}
    />
  );
}
