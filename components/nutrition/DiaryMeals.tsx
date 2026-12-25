import Link from "next/link";
import { addFoodHref } from "@/lib/diary";
import type { FoodLog } from "@/lib/fitness-types";
import type { FoodCategory } from "@/lib/food-library";
import { entryValue } from "@/lib/food-values";
import { logImagePath, valuesOfLog } from "@/lib/foods";
import { mealOf } from "@/lib/nutrition-reuse";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Card } from "@/components/ui/Card";
import { CopyIcon, MoreIcon } from "@/components/ui/icons";
import { FoodImage } from "./FoodImage";
import { MEAL_ORDER, MEAL_TYPE_LABELS } from "./nutrition-labels";

function Entry({
  log,
  date,
  onDuplicate,
  onDelete,
}: {
  log: FoodLog;
  date: string;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const detail = valuesOfLog(log) ? `${Math.round(log.protein)} ג׳ חלבון` : "חסרים ערכים";
  const calories = entryValue(log, "calories");
  return (
    <li className="flex items-center">
      <Link
        href={addFoodHref(date, { edit: log.id })}
        aria-label={`עריכה — ${log.foodName}`}
        className="tap flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2"
      >
        <FoodImage
          imagePath={logImagePath(log)}
          alt=""
          category={(log.category || "other") as FoodCategory}
          label=""
          sizes="40px"
          className="h-10 w-10 shrink-0 rounded-xl"
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14.5px] font-semibold text-foreground">
            {log.foodName}
          </span>
          <span className="block text-[12px] leading-snug tabular-nums text-muted">
            {[log.quantityText, detail].filter(Boolean).join(" · ")}
          </span>
        </span>
        <span className="shrink-0 text-[14px] font-bold tabular-nums text-foreground">
          {calories === null ? "—" : Math.round(calories).toLocaleString("he-IL")}
          <span className="ms-1 text-[11.5px] font-medium text-muted">קל׳</span>
        </span>
      </Link>
      <ActionMenu
        label={`פעולות — ${log.foodName}`}
        first={{ label: "שכפול", icon: CopyIcon, onAction: onDuplicate }}
        actionLabel="מחיקה"
        onAction={onDelete}
        className="tap -me-2 flex h-11 w-10 items-center justify-center rounded-xl text-muted"
      >
        <MoreIcon className="h-5 w-5" />
      </ActionMenu>
    </li>
  );
}

/** The day's entries by meal. Tap an entry to edit it. */
export function DiaryMeals({
  entries,
  date,
  onDuplicate,
  onDelete,
}: {
  entries: FoodLog[];
  date: string;
  onDuplicate: (log: FoodLog) => void;
  onDelete: (id: string) => void;
}) {
  return MEAL_ORDER.map((meal) => {
    const logs = entries.filter((log) => mealOf(log) === meal);
    if (logs.length === 0) return null;
    const known = logs.map((log) => entryValue(log, "calories")).filter((n) => n !== null);
    const calories = Math.round(known.reduce((sum, n) => sum + n, 0));
    return (
      <Card key={meal} role="region" aria-label={MEAL_TYPE_LABELS[meal]} className="px-3.5 pb-1 pt-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[14px] font-bold text-foreground">{MEAL_TYPE_LABELS[meal]}</h2>
          {known.length > 0 && (
            <p className="text-[12.5px] font-semibold tabular-nums text-[color:var(--accent-nutrition)]">
              {calories.toLocaleString("he-IL")} קל׳
            </p>
          )}
        </div>
        <ul className="divide-y divide-border">
          {logs.map((log) => (
            <Entry
              key={log.id}
              log={log}
              date={date}
              onDuplicate={() => onDuplicate(log)}
              onDelete={() => onDelete(log.id)}
            />
          ))}
        </ul>
      </Card>
    );
  });
}
