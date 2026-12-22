"use client";

import { addFoodLog, toggleFavoriteFood, useCustomFoods, useFavoriteFoods, useFoodLogs, useSavedFoodValues } from "@/lib/fitness-store";
import type { FoodLog } from "@/lib/fitness-types";
import type { AddFoodStep } from "@/lib/diary";
import {
  FOOD_CATEGORY_LABELS,
  foodCategoriesInLibrary,
  type FoodCategory,
} from "@/lib/food-library";
import { foodReference } from "@/lib/food-reference";
import { formatQuantity } from "@/lib/food-portions";
import {
  findFood,
  recentFoods,
  searchFoods,
  valuesOfFood,
  type Food,
  type FoodFilter,
} from "@/lib/foods";
import { repeatFoodLog } from "@/lib/nutrition-reuse";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/Field";
import { PlusIcon, StarIcon } from "@/components/ui/icons";
import { FoodImage } from "./FoodImage";

const FILTERS: Array<{ value: FoodFilter; label: string }> = [
  { value: "all", label: "הכל" },
  { value: "recent", label: "אחרונים" },
  { value: "favorites", label: "מועדפים" },
  { value: "custom", label: "המאכלים שלי" },
  ...foodCategoriesInLibrary().map((value) => ({ value, label: FOOD_CATEGORY_LABELS[value] })),
];

const EMPTY: Partial<Record<FoodFilter, string>> = {
  recent: "מאכלים שתוסיף ליומן יופיעו כאן.",
  favorites: "סימון כוכב ליד מאכל ישמור אותו כאן.",
  custom: "עדיין לא יצרת מאכלים משלך.",
};

function Row({
  name,
  detail,
  imagePath,
  category,
  onSelect,
  children,
}: {
  name: string;
  detail: string;
  imagePath?: string;
  category: FoodCategory;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-1">
      <button
        type="button"
        onClick={onSelect}
        className="tap flex min-h-[60px] min-w-0 flex-1 items-center gap-3 py-2 text-start"
      >
        <FoodImage
          imagePath={imagePath}
          alt=""
          category={category}
          label=""
          sizes="44px"
          className="h-11 w-11 shrink-0 rounded-xl"
        />
        <span className="min-w-0">
          <span className="block truncate text-[14.5px] font-semibold text-foreground">{name}</span>
          <span className="block truncate text-[12px] tabular-nums text-muted">{detail}</span>
        </span>
      </button>
      {children}
    </li>
  );
}

const ICON_BUTTON = "tap flex h-11 w-11 shrink-0 items-center justify-center rounded-xl";

/** The food database: search, recent foods, favorites and personal foods. */
export function FoodPicker({
  date,
  query,
  filter,
  onQuery,
  onFilter,
  onStep,
  onAdded,
}: {
  date: string;
  query: string;
  filter: FoodFilter;
  onQuery: (query: string) => void;
  onFilter: (filter: FoodFilter) => void;
  onStep: (step: AddFoodStep) => void;
  /** An earlier entry was logged again as it was. */
  onAdded: () => void;
}) {
  const logs = useFoodLogs();
  const customFoods = useCustomFoods();
  const favorites = useFavoriteFoods();
  const saved = useSavedFoodValues();

  const search = query.trim();
  const recents = recentFoods(logs, search || filter === "recent" ? 30 : 5).filter((log) =>
    log.foodName.toLowerCase().includes(search.toLowerCase()),
  );
  const foods =
    filter === "recent"
      ? []
      : searchFoods(query, filter, customFoods, (id) => Boolean(favorites[id]));
  const listed = new Set(foods.map((f) => f.id));
  // While searching, only entries that aren't foods of the database add anything.
  const shownRecents =
    filter === "recent"
      ? recents
      : filter === "all"
        ? recents.filter((log) => !search || !listed.has(log.sourceFoodId ?? ""))
        : [];

  const detail = (food: Food) => {
    const known = valuesOfFood(food, saved, customFoods, logs);
    if (!known) return food.custom ? "ללא ערכים" : FOOD_CATEGORY_LABELS[food.category];
    const { values, basis } = known;
    const quantity = basis.text || formatQuantity(basis.amount, basis.unit);
    const source = known.referenceId
      ? foodReference(food.id)?.form
      : food.custom
        ? ""
        : "הערכים שלך";
    return [
      values.calories !== undefined
        ? `${Math.round(values.calories)} קל׳`
        : `${Math.round(values.protein)} ג׳ חלבון`,
      quantity,
      source,
    ]
      .filter(Boolean)
      .join(" · ");
  };

  const recentRow = (log: FoodLog) => {
    const food = findFood(log.sourceFoodId, customFoods);
    return (
      <Row
        key={log.id}
        name={food?.name ?? log.foodName}
        detail={[
          log.quantityText,
          log.calories ? `${Math.round(log.calories)} קל׳` : `${Math.round(log.protein)} ג׳ חלבון`,
        ]
          .filter(Boolean)
          .join(" · ")}
        imagePath={log.imagePath}
        category={(log.category || "other") as FoodCategory}
        onSelect={() => onStep(food ? { foodId: food.id } : { log: log.id })}
      >
        <button
          type="button"
          aria-label={`הוספה מהירה — ${log.foodName}`}
          onClick={() => {
            addFoodLog(repeatFoodLog(log, date));
            onAdded();
          }}
          className={cn(
            ICON_BUTTON,
            "bg-[color:var(--accent-nutrition-soft)] text-[color:var(--accent-nutrition)]",
          )}
        >
          <PlusIcon className="h-[18px] w-[18px]" />
        </button>
      </Row>
    );
  };

  const heading = "pb-1 pt-3 text-[12px] font-bold text-muted";

  return (
    <div>
      <Input
        type="search"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        placeholder="חיפוש מאכל…"
        aria-label="חיפוש במאגר האוכל"
        autoComplete="off"
      />
      <div
        role="group"
        aria-label="סינון"
        className="no-scrollbar -mx-4 mt-2.5 flex gap-1.5 overflow-x-auto px-4 pb-1"
      >
        {FILTERS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => onFilter(value)}
            className={cn(
              "tap h-10 shrink-0 rounded-full px-3.5 text-[13px] font-semibold",
              filter === value
                ? "bg-[color:var(--accent-nutrition)] text-[color:var(--accent-contrast)]"
                : "border border-border bg-surface text-muted",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={() => onStep({ create: search })}
        className="tap mt-2.5 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-strong text-[13.5px] font-semibold text-[color:var(--accent-nutrition)]"
      >
        <PlusIcon className="h-4 w-4" />
        <span className="truncate">{search ? `מאכל חדש: ${search}` : "מאכל חדש"}</span>
      </button>

      {shownRecents.length > 0 && (
        <section data-testid="recent-foods">
          <h2 className={heading}>אחרונים</h2>
          <ul className="divide-y divide-border">{shownRecents.map(recentRow)}</ul>
        </section>
      )}

      {foods.length > 0 && (
        <section data-testid="food-results">
          <h2 className={heading}>{FILTERS.find((f) => f.value === filter)!.label}</h2>
          <ul className="divide-y divide-border">
            {foods.map((food) => {
              const favorite = Boolean(favorites[food.id]);
              return (
                <Row
                  key={food.id}
                  name={food.name}
                  detail={detail(food)}
                  imagePath={food.imagePath}
                  category={food.category}
                  onSelect={() => onStep({ foodId: food.id })}
                >
                  <button
                    type="button"
                    aria-label={`מועדף — ${food.name}`}
                    aria-pressed={favorite}
                    onClick={() => toggleFavoriteFood(food.id)}
                    className={cn(ICON_BUTTON, favorite ? "text-amber-400" : "text-faint")}
                  >
                    <StarIcon filled={favorite} className="h-5 w-5" />
                  </button>
                </Row>
              );
            })}
          </ul>
        </section>
      )}

      {foods.length + shownRecents.length === 0 && (
        <p className="py-10 text-center text-[13.5px] text-muted">
          {search ? "לא נמצאו מאכלים מתאימים." : EMPTY[filter]}
        </p>
      )}
    </div>
  );
}
