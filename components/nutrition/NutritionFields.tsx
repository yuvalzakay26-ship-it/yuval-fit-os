import { parseDecimal, type NutritionValues } from "@/lib/food-portions";

/** The four values as typed. */
export type ValueText = Record<"calories" | "protein" | "carbs" | "fat", string>;

const FIELDS = [
  { key: "calories", label: "קלוריות" },
  { key: "protein", label: "חלבון (ג׳)" },
  { key: "carbs", label: "פחמימות (ג׳)" },
  { key: "fat", label: "שומן (ג׳)" },
] as const;

export function toValueText(values?: NutritionValues | null): ValueText {
  const text = (n?: number) => (n === undefined ? "" : String(n));
  return {
    calories: text(values?.calories),
    protein: text(values?.protein),
    carbs: text(values?.carbs),
    fat: text(values?.fat),
  };
}

/** Null when a field isn't a number, "empty" when nothing was entered. */
export function parseValueText(text: ValueText): NutritionValues | "empty" | null {
  const entries = Object.values(text);
  if (entries.every((t) => t.trim() === "")) return "empty";
  if (entries.some((t) => t.trim() !== "" && parseDecimal(t) === undefined)) return null;
  const calories = parseDecimal(text.calories);
  return {
    ...(calories !== undefined ? { calories } : {}),
    protein: parseDecimal(text.protein) ?? 0,
    carbs: parseDecimal(text.carbs) ?? 0,
    fat: parseDecimal(text.fat) ?? 0,
  };
}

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
