import { parseDecimal } from "@/lib/food-portions";
import type { ValueText } from "@/lib/food-values";

const FIELDS = [
  { key: "calories", label: "קלוריות" },
  { key: "protein", label: "חלבון (ג׳)" },
  { key: "carbs", label: "פחמימות (ג׳)" },
  { key: "fat", label: "שומן (ג׳)" },
] as const;

export function NutritionFields({
  value,
  onChange,
}: {
  value: ValueText;
  onChange: (value: ValueText) => void;
}) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {FIELDS.map(({ key, label }) => (
        <label key={key} className="min-w-0">
          <span className="mb-1 block truncate text-[11px] font-semibold text-muted">{label}</span>
          <input
            id={`food-${key}`}
            inputMode="decimal"
            autoComplete="off"
            maxLength={7}
            value={value[key]}
            aria-invalid={value[key].trim() !== "" && parseDecimal(value[key]) === undefined}
            onChange={(e) => onChange({ ...value, [key]: e.target.value })}
            className="h-11 w-full rounded-xl border border-border bg-surface-2 px-1 text-center text-[16px] font-bold tabular-nums text-foreground outline-none focus:border-[color:var(--accent-nutrition)] focus:bg-surface aria-invalid:border-red-500"
          />
        </label>
      ))}
    </div>
  );
}
