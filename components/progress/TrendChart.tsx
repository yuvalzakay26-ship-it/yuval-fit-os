import { chartTicks } from "@/lib/chart";
import type { TrendBucket, TrendMetric, TrendStep } from "@/lib/progress-trends";
import { AreaChart } from "@/components/ui/AreaChart";

const WEEKDAYS = ["א", "ב", "ג", "ד", "ה", "ו", "ש"];

function axisLabel(iso: string, step: TrendStep): string {
  const [year, month, day] = iso.split("-").map(Number);
  if (step === "day") return WEEKDAYS[new Date(year, month - 1, day).getDay()];
  if (step === "week") return `${day}.${month}`;
  return step === "month" ? `${month}.${String(year).slice(2)}` : String(year);
}

/** One metric over time. Periods without data have no point; they are not zero. */
export function TrendChart({
  buckets,
  metric,
  step,
  color,
  name,
  describe,
}: {
  buckets: TrendBucket[];
  metric: TrendMetric;
  step: TrendStep;
  color: string;
  /** Accessible name. */
  name: string;
  describe: (bucket: TrendBucket) => { value: string; when: string };
}) {
  const position = (i: number) => (i + 0.5) / buckets.length;
  const points = buckets.flatMap((bucket, i) =>
    bucket.state === "tracked"
      ? [
          {
            position: position(i),
            value: bucket[metric],
            gap: i > 0 && buckets[i - 1].state !== "tracked",
            open: bucket.open,
            tooltip: describe(bucket),
          },
        ]
      : [],
  );
  const labelEvery = Math.ceil(buckets.length / (step === "day" ? 7 : 5));

  return (
    <AreaChart
      testId="trend-chart"
      name={name}
      color={color}
      points={points}
      ticks={chartTicks(0, Math.max(...points.map((p) => p.value)), metric !== "volumeKg")}
      labels={buckets.flatMap((bucket, i) =>
        i % labelEvery === 0
          ? [{ position: position(i), text: axisLabel(bucket.start, step) }]
          : [],
      )}
    />
  );
}
