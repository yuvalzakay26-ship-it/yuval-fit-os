// "הוסף שוב": log an earlier diary entry again.

import type { FoodLog } from "@/lib/fitness-types";
import { createId } from "@/lib/utils";

/** A new entry on `date` with the same food, quantity and values. */
export function repeatFoodLog(entry: FoodLog, date: string): FoodLog {
  return { ...entry, id: createId("food"), date };
}
