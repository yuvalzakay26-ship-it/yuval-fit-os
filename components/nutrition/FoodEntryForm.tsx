"use client";

import { useState } from "react";
import {
  addFoodLog,
  saveCustomFood,
  saveFoodValue,
  toggleFavoriteFood,
  useFavoriteFoods,
} from "@/lib/fitness-store";
import type { FoodLog, MealType } from "@/lib/fitness-types";
import type { FoodCategory } from "@/lib/food-library";
import { foodReference, referenceUrl } from "@/lib/food-reference";
import {
  FOOD_UNITS,
  formatOneDecimal,
  formatQuantity,
  isMeasure,
  missingWeights,
  parseDecimal,
  scaleNutrition,
  type Basis,
  type FoodUnit,
  type UnitGrams,
} from "@/lib/food-portions";
import { parseValueText, toValueText } from "@/lib/food-values";
import {
  basisOfLog,
  logImagePath,
  MAX_FOOD_NAME,
  sourcePortions,
  unitsOfFood,
  valuesOfReference,
  type Food,
  type KnownValues,
} from "@/lib/foods";
import { suggestMeal } from "@/lib/nutrition-reuse";
import { saveOrRetry } from "@/lib/save-status";
import { cn, createId } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SaveError } from "@/components/ui/SaveError";
import { Input } from "@/components/ui/Field";
import { PencilIcon, StarIcon } from "@/components/ui/icons";
import { FoodImage } from "./FoodImage";
import { MEAL_ORDER, MEAL_TYPE_LABELS } from "./nutrition-labels";
import { NutritionFields } from "./NutritionFields";
import { OffCredit } from "./OffCredit";
import { QuantityField } from "./QuantityField";

const HUNDRED_GRAMS: Basis = { amount: 100, unit: "gram" };
const QUICK: Record<"gram" | "ml" | "portion", number[]> = {
  gram: [50, 100, 150, 200, 250],
  ml: [100, 200, 250, 330, 500],
  portion: [0.5, 1, 1.5, 2, 3],
};

const sizeText = (sizes: UnitGrams = {}) =>
  Object.fromEntries(Object.entries(sizes).map(([unit, grams]) => [unit, String(grams)]));

const basisLabel = (basis: Basis) => basis.text || formatQuantity(basis.amount, basis.unit);

/** Quantity → preview → save, for a new diary entry or an existing one. */
export function FoodEntryForm({
  date,
  food,
  log,
  editing = false,
  known,
  onEditFood,
  onSaved,
}: {
  date: string;
  /** The food in the database, if it is still there. */
  food?: Food;
  /** The entry being edited, or the latest one of this food. */
  log?: FoodLog;
  editing?: boolean;
  /** Values to scale from; null when none were ever entered. */
  known: KnownValues | null;
  /** Personal foods: edit the food itself. */
  onEditFood?: () => void;
  onSaved: () => void;
}) {
  const favorites = useFavoriteFoods();
  const imagePath = food?.imagePath ?? (log && logImagePath(log));
  const measure = known?.measure ?? "gram";
  // Values belong to one quantity. An entry without values keeps its own quantity.
  const [basis, setBasis] = useState<Basis>(() =>
    known ? known.basis : editing && log ? basisOfLog(log) : HUNDRED_GRAMS,
  );
  const [initial] = useState(() => {
    // Start from the last quantity, unless its portion has no known weight.
    const last = log && basisOfLog(log);
    const usable =
      last &&
      (editing || missingWeights(basis, last.unit, known?.unitGrams ?? {}, measure).length === 0);
    const quantity = usable ? last : basis;
    return {
      name: log && !food ? log.foodName : (food?.name ?? ""),
      amount: String(quantity.amount),
      unit: quantity.unit,
      text: quantity.text,
      values: toValueText(known?.values),
    };
  });
  const [name, setName] = useState(editing && log ? log.foodName : initial.name);
  const [amount, setAmount] = useState(initial.amount);
  const [unit, setUnit] = useState<FoodUnit>(initial.unit);
  const [values, setValues] = useState(initial.values);
  // The reference values as text, while they may be in use; the user can type over them.
  const [referenceText, setReferenceText] = useState(known?.referenceId ? initial.values : null);
  const [showValues, setShowValues] = useState(!known);
  const [weights, setWeights] = useState<Partial<Record<FoodUnit, string>>>(() =>
    sizeText(known?.unitGrams),
  );
  const [meal, setMeal] = useState<MealType>(
    () => (editing && log ? log.mealType : suggestMeal(date, log)),
  );
  const [units] = useState(() => unitsOfFood(food, known, initial.unit));
  const portions = food && !food.custom ? sourcePortions(food.id) : [];
  const askWeights = missingWeights(basis, unit, {}, measure).filter((u) => !isMeasure(u));

  const unitGrams: UnitGrams = {};
  for (const [key, text] of Object.entries(weights) as Array<[FoodUnit, string]>) {
    const grams = parseDecimal(text);
    if (grams) unitGrams[key] = grams;
  }
  const quantity = parseDecimal(amount) ?? 0;
  const parsed = parseValueText(values);
  const empty = parsed === "empty";
  const result =
    parsed === null || empty
      ? null
      : scaleNutrition(parsed, basis, quantity, unit, unitGrams, measure);
  const needsWeight = !empty && missingWeights(basis, unit, unitGrams, measure).length > 0;
  const canSave = name.trim() !== "" && quantity > 0 && parsed !== null && !needsWeight;

  const usesReference =
    referenceText !== null && JSON.stringify(values) === JSON.stringify(referenceText);
  const reference = food && !food.custom ? foodReference(food.id) : undefined;
  // An old entry may come from a record that has since been replaced.
  const referenceId = usesReference ? (known?.referenceId ?? reference?.fdcId) : undefined;
  const source = referenceId !== undefined && reference?.fdcId === referenceId ? reference : null;

  const favorite = food ? Boolean(favorites[food.id]) : false;
  const [failed, setFailed] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    // Keep the original words when the quantity didn't change.
    const unchanged =
      initial.text !== undefined && amount === initial.amount && unit === initial.unit;
    const { calories, ...macros } = result ?? { protein: 0, carbs: 0, fat: 0 };
    const base: Partial<FoodLog> = editing && log ? { ...log } : {};
    delete base.calories;
    delete base.referenceId;
    delete base.unitSize;
    // A built-in food's portion size may change later; this entry's shouldn't.
    const unitSize = food && !food.custom && !isMeasure(unit) ? unitGrams[unit] : undefined;
    const saved = addFoodLog({
      ...base,
      id: editing && log ? log.id : createId("food"),
      date: editing && log ? log.date : date,
      mealType: meal,
      foodName: name.trim(),
      quantityText: unchanged ? initial.text! : formatQuantity(quantity, unit),
      ...macros,
      ...(calories !== undefined ? { calories } : {}),
      ...(referenceId !== undefined ? { referenceId } : {}),
      ...(unitSize ? { unitSize } : {}),
      ...(!editing && imagePath ? { imagePath } : {}),
      ...(!editing && (food?.category ?? log?.category)
        ? { category: food?.category ?? log?.category }
        : {}),
      ...(!editing && food ? { sourceFoodId: food.id } : {}),
    });
    if (!saved) {
      setFailed(true);
      return;
    }

    // Remember new values for next time. Editing an entry changes only that entry.
    const changed =
      JSON.stringify([values, unitGrams, basisLabel(basis), referenceId]) !==
      JSON.stringify([
        initial.values,
        known?.unitGrams ?? {},
        known ? basisLabel(known.basis) : "",
        known?.referenceId,
      ]);
    if (!editing && food && !empty && changed && parsed) {
      // Sizes from the source stay out, so they are never taken for the user's own.
      const own = Object.entries(unitGrams).filter(
        ([key, grams]) => known?.sourceGrams?.[key as FoodUnit] !== grams,
      );
      const stored = {
        quantity: basisLabel(basis),
        unitGrams: Object.fromEntries(own) as UnitGrams,
      };
      if (food.custom) {
        saveOrRetry(`custom-food:${food.id}`, () =>
          saveCustomFood({ id: food.id, name: food.name, ...stored, ...parsed }),
        );
      } else {
        saveFoodValue({
          sourceFoodId: food.id,
          foodName: food.name,
          imagePath: food.imagePath,
          category: food.category,
          ...stored,
          ...parsed,
          calories: parsed.calories ?? 0,
          ...(referenceId !== undefined ? { referenceId } : {}),
          updatedAt: new Date().toISOString(),
        });
      }
    }
    onSaved();
  };

  const restoreReference = () => {
    const known = food && valuesOfReference(food.id);
    if (!known) return;
    const text = toValueText(known.values);
    setBasis(known.basis);
    setValues(text);
    setReferenceText(text);
    setWeights({ ...sizeText(known.unitGrams), ...weights });
  };

  const bases: Basis[] = [HUNDRED_GRAMS, { amount: 1, unit: unit === "gram" ? "serving" : unit }];
  const macros = [
    { label: "חלבון", value: result?.protein },
    { label: "פחמימות", value: result?.carbs },
    { label: "שומן", value: result?.fat },
  ];

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="flex items-center gap-3">
        <FoodImage
          imagePath={imagePath}
          alt=""
          category={(food?.category ?? (log?.category || "other")) as FoodCategory}
          label=""
          sizes="56px"
          className="h-14 w-14 shrink-0"
        />
        {editing ? (
          <Input
            aria-label="שם המאכל"
            value={name}
            maxLength={MAX_FOOD_NAME}
            onChange={(e) => setName(e.target.value)}
            className="min-w-0 flex-1 font-bold"
          />
        ) : (
          <h1 className="min-w-0 flex-1 break-words text-[20px] font-extrabold leading-tight text-foreground">
            {name}
          </h1>
        )}
        {food && !editing && (
          <button
            type="button"
            aria-label="מועדף"
            aria-pressed={favorite}
            onClick={() => toggleFavoriteFood(food.id)}
            className={cn(
              "tap flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
              favorite ? "text-amber-400" : "text-faint",
            )}
          >
            <StarIcon filled={favorite} className="h-[22px] w-[22px]" />
          </button>
        )}
      </div>

      <Card className="space-y-3 p-3.5">
        <QuantityField
          id="food-amount"
          label="כמות"
          amount={amount}
          unit={unit}
          units={units}
          onAmount={setAmount}
          onUnit={(next) => {
            // 150 grams doesn't become 150 slices.
            if (isMeasure(next) !== isMeasure(unit)) setAmount(isMeasure(next) ? "100" : "1");
            setUnit(next);
          }}
        />
        <div className="flex gap-1.5">
          {QUICK[isMeasure(unit) ? unit : "portion"].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={quantity === n}
              onClick={() => setAmount(String(n))}
              className={cn(
                "tap h-9 flex-1 rounded-lg border text-[13px] font-semibold tabular-nums",
                quantity === n
                  ? "border-[color:var(--accent-nutrition)] text-[color:var(--accent-nutrition)]"
                  : "border-border text-muted",
              )}
            >
              {n}
            </button>
          ))}
        </div>
        {!empty &&
          askWeights.map((u) => (
            <label key={u} className="flex items-center justify-between gap-3 text-[13px]">
              <span className="font-semibold text-foreground">
                כמה {FOOD_UNITS[measure].one} יש ב{FOOD_UNITS[u].one}?
                {portions
                  .filter((p) => p.unit === u && p.grams === unitGrams[u])
                  .map((p) => (
                    <span key={u} className="block text-[11.5px] font-normal text-muted">
                      {[u === "cup" && "כוס של 240 מ״ל", p.note, "לפי USDA"]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  ))}
              </span>
              <input
                inputMode="decimal"
                autoComplete="off"
                maxLength={6}
                value={weights[u] ?? ""}
                onChange={(e) => setWeights({ ...weights, [u]: e.target.value })}
                className="h-11 w-24 rounded-xl border border-border-strong bg-surface-2 text-center text-[16px] font-bold tabular-nums text-foreground outline-none focus:border-[color:var(--accent-nutrition)]"
              />
            </label>
          ))}
        {unit === "ml" && measure === "gram" && unitGrams.ml && (
          <p className="text-[12px] text-muted">
            1 מ״ל שוקל {unitGrams.ml} גרם · לפי USDA
          </p>
        )}
      </Card>

      <Card data-testid="food-preview" aria-live="polite" className="p-3.5">
        <div className="grid grid-cols-4 items-end gap-2 text-center tabular-nums">
          <div>
            <p className="text-[24px] font-extrabold leading-none text-[color:var(--accent-nutrition)]">
              {result?.calories === undefined ? "—" : Math.round(result.calories)}
            </p>
            <p className="mt-1.5 text-[11.5px] text-muted">קלוריות</p>
          </div>
          {macros.map(({ label, value }) => (
            <div key={label}>
              <p className="text-[17px] font-bold leading-none text-foreground">
                {value === undefined ? "—" : `${formatOneDecimal(value)} ג׳`}
              </p>
              <p className="mt-1.5 text-[11.5px] text-muted">{label}</p>
            </div>
          ))}
        </div>

        <div className="mt-3 border-t border-border pt-2.5">
          {showValues ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12.5px] font-semibold text-foreground">
                  ערכים ל־{basisLabel(basis)}
                </p>
                {!known && !editing && (
                  <div role="group" aria-label="הערכים הם עבור" className="flex gap-1">
                    {bases.map((option) => {
                      const text = formatQuantity(option.amount, option.unit);
                      return (
                        <button
                          key={text}
                          type="button"
                          aria-pressed={basisLabel(basis) === text}
                          onClick={() => setBasis(option)}
                          className={cn(
                            "tap h-9 rounded-lg px-2.5 text-[12px] font-semibold",
                            basisLabel(basis) === text
                              ? "bg-[color:var(--accent-nutrition-soft)] text-[color:var(--accent-nutrition)]"
                              : "text-muted",
                          )}
                        >
                          {text}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <NutritionFields value={values} onChange={setValues} />
              <p className="text-[11.5px] text-muted">
                {parsed === null
                  ? "אפשר להזין מספרים בלבד."
                  : empty
                    ? "בלי ערכים, המאכל יירשם אבל לא ישפיע על הסיכום היומי."
                    : editing
                      ? "השינוי יחול על הרשומה הזו בלבד."
                      : usesReference
                        ? "אפשר להחליף בערכים מתווית המוצר, והם יישמרו לפעם הבאה."
                        : food
                          ? "הערכים יישמרו לפעם הבאה."
                          : ""}
              </p>
              {source ? (
                <a
                  href={referenceUrl(source.fdcId)}
                  target="_blank"
                  rel="noopener noreferrer"
                  dir="ltr"
                  className="block text-left text-[11.5px] text-muted underline"
                >
                  USDA FoodData Central: {source.description}
                </a>
              ) : (
                reference &&
                !editing && (
                  <button
                    type="button"
                    onClick={restoreReference}
                    className="tap min-h-9 text-[12.5px] font-semibold text-[color:var(--accent-nutrition)]"
                  >
                    חזרה לערכי USDA
                  </button>
                )
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => (onEditFood ? onEditFood() : setShowValues(true))}
              className="tap flex min-h-9 w-full items-center justify-between gap-2 text-[12px] text-muted"
            >
              <span className="min-w-0 text-start">
                {needsWeight
                  ? measure === "ml"
                    ? "חסר נפח כדי לחשב"
                    : "חסר משקל כדי לחשב"
                  : [
                      usesReference ? "ערכי USDA" : reference ? "הערכים שלך" : "",
                      `לפי ${basisLabel(basis)}`,
                      source?.form,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
              </span>
              <span className="flex shrink-0 items-center gap-1 font-semibold text-[color:var(--accent-nutrition)]">
                <PencilIcon className="h-3.5 w-3.5" /> עריכת ערכים
              </span>
            </button>
          )}
          {food?.product?.source === "openfoodfacts" && (
            <OffCredit barcode={food.product.barcode} corrected={food.product.corrected} />
          )}
        </div>
      </Card>

      <div role="group" aria-label="ארוחה" className="grid grid-cols-4 gap-1.5">
        {MEAL_ORDER.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={meal === value}
            onClick={() => setMeal(value)}
            className={cn(
              "tap h-10 rounded-xl border text-[12px] font-semibold",
              meal === value
                ? "border-[color:var(--accent-nutrition)] bg-[color:var(--accent-nutrition-soft)] text-[color:var(--accent-nutrition)]"
                : "border-border bg-surface text-muted",
            )}
          >
            {MEAL_TYPE_LABELS[value]}
          </button>
        ))}
      </div>

      <SaveError show={failed} />
      <Button type="submit" size="lg" disabled={!canSave} className="nutrition-gradient w-full shadow-glow-nutrition">
        {editing ? "שמירת שינויים" : "שמירה ליומן"}
      </Button>
    </form>
  );
}
