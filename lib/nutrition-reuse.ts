// Logging an earlier diary entry again.

import type { FoodLog, MealType } from "@/lib/fitness-types";
import { guessMealType } from "@/lib/nutrition-photo";
import { createId, todayISO } from "@/lib/utils";

const MEALS: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

/** Restored entries may hold anything; an unknown meal counts as a snack. */
export const mealOf = (log: FoodLog): MealType =>
  MEALS.includes(log.mealType) ? log.mealType : "snack";

/** The meal for a new entry. The clock says nothing about a past day's meals. */
export function suggestMeal(date: string, earlier?: FoodLog): MealType {
  return date !== todayISO() && earlier ? mealOf(earlier) : guessMealType();
}

/** A new entry on `date` with the same food, quantity and values. */
export function repeatFoodLog(entry: FoodLog, date: string): FoodLog {
  return { ...entry, id: createId("food"), date };
}
