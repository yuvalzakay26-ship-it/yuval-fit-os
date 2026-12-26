import type { ProgressRange } from "@/lib/progress-trends";
import { cn } from "@/lib/utils";

const RANGES: Array<{ value: ProgressRange; label: string }> = [
  { value: "week", label: "שבוע" },
  { value: "month", label: "חודש" },
  { value: "3m", label: "3 חודשים" },
  { value: "all", label: "הכל" },
];

export function dayMonth(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day}.${month}${year === new Date().getFullYear() ? "" : `.${year}`}`;
}

export const span = ({ start, end }: { start: string; end: string }) =>
  start === end ? dayMonth(start) : `${dayMonth(start)} – ${dayMonth(end)}`;

/** The period of the workout, nutrition and body trends. */
export function RangeFilter({
  range,
  onRange,
}: {
  range: ProgressRange;
  onRange: (range: ProgressRange) => void;
}) {
  return (
    <div
      role="group"
      aria-label="טווח זמן"
      className="grid grid-cols-4 gap-1 rounded-2xl border border-border bg-surface-2 p-1"
    >
      {RANGES.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          aria-pressed={range === value}
          onClick={() => onRange(value)}
          className={cn(
            "tap h-11 rounded-xl text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]",
            range === value
              ? "bg-surface font-bold text-foreground shadow-soft dark:bg-[color:var(--border-strong)]"
              : "font-semibold text-muted",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
