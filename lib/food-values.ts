// The four nutrition values: as typed in a form, and what a diary entry says about them.

import type { FoodLog } from "./fitness-types";
import { parseDecimal, type Measure, type NutritionValues } from "./food-portions";

export type ValueText = Record<"calories" | "protein" | "carbs" | "fat", string>;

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

/** The most 100 g can hold. 100 ml of a syrup weighs more than 100 g. */
export const maxPer100 = (measure: Measure | null) => (measure === "gram" ? 100 : 150);

/** Whether 100 g or ml can't hold these values, or their calories don't fit the macros. */
export function looksWrong(
  { calories, protein, carbs, fat }: NutritionValues,
  measure: Measure = "gram",
): boolean {
  if (protein + carbs + fat > maxPer100(measure) + 1) return true;
  if (calories === undefined) return false;
  const expected = 4 * protein + 4 * carbs + 9 * fat;
  return Math.abs(expected - calories) > Math.max(20, calories * 0.25);
}

/** Products from a barcode, and personal foods (`createId` gives them "cfood"). */
export const PRODUCT_ID = "barcode-";
export const isProductId = (id?: string) => Boolean(id?.startsWith(PRODUCT_ID));
export const isOwnId = (id?: string) => isProductId(id) || Boolean(id?.startsWith("cfood"));

/**
 * What an entry says about a value, or null when it was never entered. A real zero is 0.
 *
 * Calories are left out of an entry then. Entries made from older saved values may hold 0
 * instead, recognizable by macros that can't add up to it.
 *
 * Macros are always stored, as 0 when unknown, so all-zero macros count as a value only
 * when they come from a reference record or a product, or go with zero calories.
 */
export function entryValue(log: FoodLog, metric: keyof ValueText): number | null {
  const { calories, protein, carbs, fat, referenceId, sourceFoodId } = log;
  if (metric === "calories") {
    if (calories === undefined) return null;
    const sure = calories > 0 || referenceId !== undefined || isOwnId(sourceFoodId);
    return sure || !looksWrong({ calories, protein, carbs, fat }) ? calories : null;
  }
  const entered =
    protein + carbs + fat > 0 ||
    referenceId !== undefined ||
    calories === 0 ||
    (isProductId(sourceFoodId) && calories !== undefined);
  return entered ? log[metric] : null;
}
