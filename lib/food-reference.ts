// Reference values of the built-in foods, per 100 g. See docs/FOOD_DATABASE.md.

import { FOOD_NUTRITION } from "./food-nutrition";
import type { FoodUnit, NutritionValues } from "./food-portions";

/** Raw: not cooked, dried or shelled at most. Prepared: as sold, or a recipe. */
export type FoodState = "raw" | "cooked" | "prepared";

const STATE_LABELS: Record<FoodState, string> = {
  raw: "ללא בישול",
  cooked: "אחרי בישול",
  prepared: "",
};

export interface FoodPortion {
  unit: FoodUnit;
  /** Grams in one, from the same record. Undefined when it depends on the product. */
  grams?: number;
  /** Which one it is, e.g. "בינוני". */
  note?: string;
}

export interface FoodReference {
  /** Record number in USDA FoodData Central. */
  fdcId: number;
  dataset: string;
  /** The record's own name. */
  description: string;
  state: FoodState;
  /** What the values are for, e.g. "יבשה, לפני בישול". Empty when the name says it all. */
  form: string;
  values: NutritionValues & { calories: number };
  /** The units that suit the food, besides grams. */
  portions: FoodPortion[];
}

/** Undefined for foods without a reliable source, and for personal foods. */
export function foodReference(foodId: string): FoodReference | undefined {
  if (!Object.hasOwn(FOOD_NUTRITION, foodId)) return undefined;
  const [fdcId, dataset, state, form, calories, protein, carbs, fat, description, portions] =
    FOOD_NUTRITION[foodId];
  return {
    fdcId,
    dataset,
    description,
    state,
    form: form || STATE_LABELS[state],
    values: { calories, protein, carbs, fat },
    portions: portions.map(([unit, grams, note]) => ({
      unit,
      ...(grams > 0 ? { grams } : {}),
      ...(note ? { note } : {}),
    })),
  };
}

export const referenceUrl = (fdcId: number) =>
  `https://fdc.nal.usda.gov/food-details/${fdcId}/nutrients`;
