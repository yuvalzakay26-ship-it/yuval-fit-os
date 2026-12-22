// The food database as the diary uses it: the built-in library plus personal foods, and
// the values known for each. Pure functions. See docs/FOOD_LOGGING.md.

import type { CustomFood, FoodLog, SavedFoodValue } from "./fitness-types";
import { filterFoods, FOOD_LIBRARY, type FoodCategory } from "./food-library";
import {
  basisFromText,
  FOOD_UNITS,
  type Basis,
  type FoodUnit,
  type NutritionValues,
  type UnitGrams,
} from "./food-portions";

export const MAX_FOOD_NAME = 60;

export interface Food {
  id: string;
  name: string;
  category: FoodCategory;
  imagePath?: string;
  custom: boolean;
}

export type FoodFilter = FoodCategory | "all" | "recent" | "favorites" | "custom";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isAmount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

/** Weights per unit without anything that isn't a positive number. */
export function sanitizeUnitGrams(value: unknown): UnitGrams {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      ([unit, grams]) =>
        unit !== "gram" && Object.hasOwn(FOOD_UNITS, unit) && isAmount(grams) && grams > 0,
    ),
  ) as Partial<Record<FoodUnit, number>>;
}

/** Stored or restored personal foods, without entries the app can't show. */
export function sanitizeCustomFoods(value: unknown): CustomFood[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((raw): CustomFood[] => {
    if (!isRecord(raw)) return [];
    const { id, name, quantity, calories, protein, carbs, fat } = raw;
    if (typeof id !== "string" || !id || seen.has(id)) return [];
    if (typeof name !== "string" || !name.trim() || typeof quantity !== "string") return [];
    if (!isAmount(protein) || !isAmount(carbs) || !isAmount(fat)) return [];
    seen.add(id);
    return [
      {
        id,
        name,
        quantity,
        ...(isAmount(calories) ? { calories } : {}),
        protein,
        carbs,
        fat,
        unitGrams: sanitizeUnitGrams(raw.unitGrams),
        createdAt: typeof raw.createdAt === "string" ? raw.createdAt : "",
      },
    ];
  });
}

const LIBRARY = new Map<string, Food>(
  FOOD_LIBRARY.map(({ id, nameHe, category, imagePath }) => [
    id,
    { id, name: nameHe, category, imagePath, custom: false },
  ]),
);

const customFood = ({ id, name }: CustomFood): Food => ({
  id,
  name,
  category: "other",
  custom: true,
});

export function findFood(id: string | undefined, customFoods: CustomFood[]): Food | undefined {
  if (!id) return undefined;
  const custom = customFoods.find((f) => f.id === id);
  return custom ? customFood(custom) : LIBRARY.get(id);
}

/** Personal foods first, then the library in its own order. */
export function searchFoods(
  query: string,
  filter: Exclude<FoodFilter, "recent">,
  customFoods: CustomFood[],
  isFavorite: (id: string) => boolean,
): Food[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (text: string) => words.every((word) => text.toLowerCase().includes(word));
  const custom =
    filter === "all" || filter === "custom" || filter === "favorites"
      ? customFoods.filter((f) => matches(f.name)).map(customFood)
      : [];
  const library =
    filter === "custom"
      ? []
      : filterFoods(filter === "favorites" ? "all" : filter)
          .filter((item) => matches(`${item.nameHe} ${item.nameEn ?? ""}`))
          .map((item) => LIBRARY.get(item.id)!);
  const foods = [...custom, ...library];
  return filter === "favorites" ? foods.filter((f) => isFavorite(f.id)) : foods;
}

/** The most recent entry of each food, newest first. */
export function recentFoods(logs: FoodLog[], limit = 8): FoodLog[] {
  const seen = new Set<string>();
  // Within a day, entries are stored oldest first.
  return [...logs]
    .reverse()
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .filter((log) => {
      const key = log.sourceFoodId || log.foodName.trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit);
}

export interface KnownValues {
  values: NutritionValues;
  basis: Basis;
  unitGrams: UnitGrams;
}

type Stored = NutritionValues & { quantity: string; unitGrams?: UnitGrams };

/** Null when everything is empty: no values were entered. */
function known({ quantity, unitGrams, calories, protein, carbs, fat }: Stored): KnownValues | null {
  if (!calories && protein + carbs + fat === 0) return null;
  return {
    // Older saved values stored calories that weren't entered as 0.
    values: { ...(calories ? { calories } : {}), protein, carbs, fat },
    basis: basisFromText(quantity),
    unitGrams: sanitizeUnitGrams(unitGrams),
  };
}

/** The values of a diary entry, for the quantity it was logged with. */
export function valuesOfLog(log: FoodLog): KnownValues | null {
  return known({ ...log, quantity: log.quantityText });
}

/** The user's values for a food: saved ones, or else those of its latest entry. */
export function valuesOfFood(
  food: Food,
  saved: Record<string, SavedFoodValue>,
  customFoods: CustomFood[],
  logs: FoodLog[],
): KnownValues | null {
  const stored = food.custom ? customFoods.find((f) => f.id === food.id) : saved[food.id];
  const values = stored && known(stored);
  if (values) return values;
  for (const log of recentFoods(
    logs.filter((l) => l.sourceFoodId === food.id && valuesOfLog(l) !== null),
    1,
  )) {
    return valuesOfLog(log);
  }
  return null;
}
