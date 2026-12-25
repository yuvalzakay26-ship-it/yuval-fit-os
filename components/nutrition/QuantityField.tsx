import {
  FOOD_UNITS,
  isMeasure,
  parseDecimal,
  UNIT_ORDER,
  type FoodUnit,
} from "@/lib/food-portions";
import { cn } from "@/lib/utils";

/** An amount with −/+ and the unit it is in. */
export function QuantityField({
  id,
  label,
  amount,
  unit,
  units = UNIT_ORDER,
  onAmount,
  onUnit,
}: {
  id: string;
  label: string;
  /** As typed. */
  amount: string;
  unit: FoodUnit;
  /** The units to choose from. */
  units?: FoodUnit[];
  onAmount: (amount: string) => void;
  onUnit: (unit: FoodUnit) => void;
}) {
  const size = isMeasure(unit) ? 10 : 0.5;
  const current = parseDecimal(amount) ?? 0;
  const step = (by: number) => onAmount(String(+Math.max(0, current + by).toFixed(2)));
  const button =
    "tap flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-2 text-[22px] font-bold leading-none text-foreground disabled:opacity-40";

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[12px] font-semibold text-muted">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="הפחתה"
          disabled={current <= size}
          onClick={() => step(-size)}
          className={button}
        >
          −
        </button>
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          maxLength={7}
          value={amount}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => onAmount(e.target.value)}
          className="h-12 min-w-0 flex-1 rounded-xl border border-border bg-surface-2 text-center text-[22px] font-extrabold tabular-nums text-foreground outline-none focus:border-[color:var(--accent-nutrition)] focus:bg-surface"
        />
        <button type="button" aria-label="הוספה" onClick={() => step(size)} className={button}>
          +
        </button>
      </div>
      <div
        role="group"
        aria-label="יחידת מידה"
        className="mt-2 grid gap-1 rounded-xl bg-surface-2 p-1"
        style={{
          gridTemplateColumns: `repeat(${
            units.length > 6 ? Math.ceil(units.length / 2) : units.length
          }, minmax(0, 1fr))`,
        }}
      >
        {units.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={unit === value}
            onClick={() => onUnit(value)}
            className={cn(
              "tap h-10 rounded-lg text-[12.5px]",
              unit === value
                ? "bg-surface font-bold text-foreground shadow-soft dark:bg-[color:var(--border-strong)]"
                : "font-semibold text-muted",
            )}
          >
            {FOOD_UNITS[value].one}
          </button>
        ))}
      </div>
    </div>
  );
}
