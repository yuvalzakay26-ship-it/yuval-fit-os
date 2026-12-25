"use client";

import { useEffect, useRef, useState } from "react";
import {
  addFoodLog,
  removeFoodLog,
  toggleFavoriteFood,
  useCustomFoods,
  useFavoriteFoods,
  useFoodLogs,
  useSavedFoodValues,
} from "@/lib/fitness-store";
import type { FoodLog } from "@/lib/fitness-types";
import type { AddFoodStep } from "@/lib/diary";
import {
  FOOD_CATEGORY_LABELS,
  foodCategoriesInLibrary,
  type FoodCategory,
} from "@/lib/food-library";
import { formatOneDecimal, formatQuantity } from "@/lib/food-portions";
import { foodReference } from "@/lib/food-reference";
import {
  findFood,
  logImagePath,
  normalizeSearch,
  recentFoods,
  searchFoods,
  valuesOfFood,
  valuesOfLog,
  type Food,
  type FoodFilter,
  type KnownValues,
} from "@/lib/foods";
import { repeatFoodLog, suggestMeal } from "@/lib/nutrition-reuse";
import { saveOrRetry } from "@/lib/save-status";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/Field";
import { BarcodeIcon, PlusIcon, StarIcon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/useToast";
import { FoodImage } from "./FoodImage";
import { MEAL_TYPE_LABELS } from "./nutrition-labels";

const LISTS: Array<{ value: FoodFilter; label: string }> = [
  { value: "all", label: "מאגר" },
  { value: "recent", label: "אחרונים" },
  { value: "favorites", label: "מועדפים" },
  { value: "custom", label: "שלי" },
];

const CATEGORIES: Array<{ value: FoodFilter; label: string }> = [
  { value: "all", label: "הכל" },
  ...foodCategoriesInLibrary().map((value) => ({ value, label: FOOD_CATEGORY_LABELS[value] })),
];

const EMPTY: Partial<Record<FoodFilter, string>> = {
  recent: "מאכלים שתוסיף ליומן יופיעו כאן.",
  favorites: "סימון כוכב ליד מאכל ישמור אותו כאן.",
  custom: "עדיין לא יצרת מאכלים משלך.",
};

function Row({
  name,
  known,
  quantity,
  note,
  imagePath,
  category,
  onSelect,
  children,
}: {
  name: string;
  /** Null when the food has no values yet. */
  known: KnownValues | null;
  /** What the values are for. */
  quantity: string;
  /** What was measured, e.g. "אחרי בישול". */
  note?: string;
  imagePath?: string;
  category: FoodCategory;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  const facts = known
    ? [
        known.values.calories === undefined
          ? "קלוריות לא ידועות"
          : `${Math.round(known.values.calories)} קל׳`,
        `${formatOneDecimal(known.values.protein)} ג׳ חלבון`,
        quantity,
      ].filter(Boolean)
    : [];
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
          <span className="block text-[14.5px] font-semibold leading-snug text-foreground">
            {name}
          </span>
          {known ? (
            <span className="mt-0.5 block text-[12px] leading-snug tabular-nums text-muted">
              {/* Wraps between facts, never inside one. */}
              {facts.map((fact, i) => (
                <span key={i}>
                  {i > 0 && " · "}
                  <span className={cn("inline-block", i < 2 && "font-semibold text-foreground")}>
                    {fact}
                  </span>
                </span>
              ))}
              {note && <span className="block">{note}</span>}
            </span>
          ) : (
            <span className="mt-1 inline-block rounded-md border border-dashed border-border-strong px-1.5 py-0.5 text-[11.5px] font-semibold leading-none text-muted">
              חסרים ערכים
            </span>
          )}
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
}: {
  date: string;
  query: string;
  filter: FoodFilter;
  onQuery: (query: string) => void;
  onFilter: (filter: FoodFilter) => void;
  onStep: (step: AddFoodStep) => void;
}) {
  const logs = useFoodLogs();
  const customFoods = useCustomFoods();
  const favorites = useFavoriteFoods();
  const saved = useSavedFoodValues();
  const { toast, showToast } = useToast();
  // As they were on opening, so adding one doesn't move the others under the finger.
  const [earlierLogs] = useState(logs);

  const inLibrary = !LISTS.some((l) => l.value === filter && l.value !== "all");
  const activeCategory = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    activeCategory.current?.scrollIntoView({
      behavior: "instant",
      block: "nearest",
      inline: "center",
    });
  }, [filter]);

  // New results start from the top.
  const toTop = () => window.scrollTo({ top: 0, behavior: "instant" });
  const changeFilter = (value: FoodFilter) => {
    onFilter(value);
    toTop();
  };

  const search = query.trim();
  const recents = recentFoods(earlierLogs, search || filter === "recent" ? 30 : 5).filter((log) =>
    normalizeSearch(log.foodName).includes(normalizeSearch(search)),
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

  const addAgain = (log: FoodLog) => {
    const meal = suggestMeal(date, log);
    const entry = { ...repeatFoodLog(log, date), mealType: meal };
    saveOrRetry(`food-again:${log.id}`, () => {
      if (!addFoodLog(entry)) return false;
      showToast(`${log.foodName} נוסף ל${MEAL_TYPE_LABELS[meal]}`, () => removeFoodLog(entry.id));
      return true;
    });
  };

  const recentRow = (log: FoodLog) => {
    const food = findFood(log.sourceFoodId, customFoods);
    return (
      <Row
        key={log.id}
        name={food?.name ?? log.foodName}
        known={valuesOfLog(log)}
        quantity={log.quantityText}
        imagePath={logImagePath(log)}
        category={(log.category || "other") as FoodCategory}
        onSelect={() => onStep(food ? { foodId: food.id } : { log: log.id })}
      >
        <button
          type="button"
          aria-label={`הוספה מהירה — ${log.foodName}`}
          onClick={() => addAgain(log)}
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

  const foodRow = (food: Food) => {
    const favorite = Boolean(favorites[food.id]);
    const known = valuesOfFood(food, saved, customFoods, logs);
    return (
      <Row
        key={food.id}
        name={food.name}
        known={known}
        quantity={
          known ? known.basis.text || formatQuantity(known.basis.amount, known.basis.unit) : ""
        }
        note={
          known?.referenceId
            ? foodReference(food.id)?.form
            : food.custom
              ? food.product?.source === "openfoodfacts"
                ? "Open Food Facts"
                : undefined
              : "הערכים שלך"
        }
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
  };

  const heading = "pb-1 pt-3 text-[12px] font-bold text-muted";
  const title = [...CATEGORIES.slice(1), ...LISTS].find((f) => f.value === filter)?.label;

  return (
    <div>
      <div
        role="group"
        aria-label="רשימה"
        className="grid grid-cols-4 gap-1 rounded-xl border border-border bg-surface p-1"
      >
        {LISTS.map(({ value, label }) => {
          const active = value === "all" ? inLibrary : filter === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              onClick={() => changeFilter(value)}
              className={cn(
                "tap h-10 rounded-lg text-[13px]",
                active
                  ? "bg-[color:var(--accent-nutrition-soft)] font-bold text-[color:var(--accent-nutrition)]"
                  : "font-semibold text-muted",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div
        data-testid="food-search"
        className="sticky z-20 -mx-4 bg-background px-4 pb-2 pt-2"
        style={{ top: "var(--app-header-height)" }}
      >
        <Input
          type="search"
          value={query}
          onChange={(e) => {
            onQuery(e.target.value);
            toTop();
          }}
          placeholder="חיפוש מאכל…"
          aria-label="חיפוש במאגר האוכל"
          autoComplete="off"
          enterKeyHint="search"
          className="border-border-strong"
        />
        {inLibrary && (
          <div
            role="group"
            aria-label="קטגוריה"
            className="no-scrollbar -mx-4 mt-2 flex gap-1.5 overflow-x-auto px-4"
          >
            {CATEGORIES.map(({ value, label }) => (
              <button
                key={value}
                ref={filter === value ? activeCategory : undefined}
                type="button"
                aria-pressed={filter === value}
                onClick={() => changeFilter(value)}
                className={cn(
                  "tap h-10 shrink-0 rounded-full border px-3.5 text-[13px] font-semibold",
                  filter === value
                    ? "border-transparent bg-[color:var(--accent-nutrition)] text-[color:var(--accent-contrast)]"
                    : "border-border bg-surface text-muted",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-4 text-[13.5px] font-semibold text-[color:var(--accent-nutrition)]">
        <button
          type="button"
          onClick={() => onStep({ create: search })}
          className="tap flex h-11 min-w-0 items-center gap-1.5"
        >
          <PlusIcon className="h-4 w-4 shrink-0" />
          <span className="truncate">{search ? `מאכל חדש: ${search}` : "מאכל חדש"}</span>
        </button>
        <button
          type="button"
          onClick={() => onStep({ scan: "" })}
          className="tap flex h-11 shrink-0 items-center gap-1.5"
        >
          <BarcodeIcon className="h-[18px] w-[18px]" />
          סריקת ברקוד
        </button>
      </div>

      {shownRecents.length > 0 && (
        <section data-testid="recent-foods">
          <h2 className={cn(heading, "pt-1")}>אחרונים</h2>
          <ul className="divide-y divide-border">{shownRecents.map(recentRow)}</ul>
        </section>
      )}

      {foods.length > 0 && (
        <section data-testid="food-results">
          <h2 className={cn(heading, shownRecents.length === 0 && "pt-1")}>{title}</h2>
          <ul className="divide-y divide-border">{foods.map(foodRow)}</ul>
        </section>
      )}

      {foods.length + shownRecents.length === 0 && (
        <p className="py-10 text-center text-[13.5px] text-muted">
          {search ? "לא נמצאו מאכלים מתאימים." : EMPTY[filter]}
        </p>
      )}
      {toast}
    </div>
  );
}
