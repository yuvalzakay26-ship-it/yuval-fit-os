// The food database as the diary uses it: the built-in library plus personal foods, and
// the values known for each. Pure functions. See docs/FOOD_LOGGING.md.

import { parseBarcode } from "./barcode";
import type { CustomFood, FoodLog, ProductInfo, SavedFoodValue } from "./fitness-types";
import { filterFoods, FOOD_LIBRARY, type FoodCategory } from "./food-library";
import { foodReference } from "./food-reference";
import {
  basisFromText,
  FOOD_UNITS,
  isMeasure,
  type Basis,
  type FoodUnit,
  type Measure,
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
  product?: ProductInfo;
}

export type FoodFilter = FoodCategory | "all" | "recent" | "favorites" | "custom";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isAmount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

/** Sizes per unit without anything that isn't a positive number. */
export function sanitizeUnitGrams(value: unknown): UnitGrams {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      ([unit, grams]) =>
        Object.hasOwn(FOOD_UNITS, unit) &&
        !isMeasure(unit as FoodUnit) &&
        isAmount(grams) &&
        grams > 0,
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

const PRODUCT_ID = "barcode-";
/** One saved product per barcode. */
export const productId = (barcode: string) => PRODUCT_ID + barcode;
export const isProductId = (id?: string) => Boolean(id?.startsWith(PRODUCT_ID));

/** Stored or restored foods with a barcode. */
export function sanitizeProducts(value: unknown): CustomFood[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((raw): CustomFood[] => {
    const [food] = sanitizeCustomFoods([raw]);
    const info: unknown = isRecord(raw) ? raw.product : null;
    if (!food || !isRecord(info) || typeof info.barcode !== "string") return [];
    const barcode = parseBarcode(info.barcode);
    if (!barcode || food.id !== productId(barcode) || seen.has(food.id)) return [];
    seen.add(food.id);
    return [
      {
        ...food,
        product: {
          barcode,
          source: info.source === "openfoodfacts" ? "openfoodfacts" : "user",
          ...(info.corrected === true ? { corrected: true } : {}),
        },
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

const customFood = ({ id, name, product }: CustomFood): Food => ({
  id,
  name,
  category: "other",
  custom: true,
  ...(product ? { product } : {}),
});

export function findFood(id: string | undefined, customFoods: CustomFood[]): Food | undefined {
  if (!id) return undefined;
  const custom = customFoods.find((f) => f.id === id);
  return custom ? customFood(custom) : LIBRARY.get(id);
}

/** The food's current photo, so a corrected one also shows on earlier entries. */
export function logImagePath(log: FoodLog): string | undefined {
  const food = log.sourceFoodId ? LIBRARY.get(log.sourceFoodId) : undefined;
  return food ? food.imagePath : log.imagePath;
}

/** Phones type קוטג' or קוטג׳; both should match. */
export const normalizeSearch = (text: string) => text.toLowerCase().replace(/['"׳״’”]/g, "");

/** Personal foods first, then the library in its own order. */
export function searchFoods(
  query: string,
  filter: Exclude<FoodFilter, "recent">,
  customFoods: CustomFood[],
  isFavorite: (id: string) => boolean,
): Food[] {
  const words = normalizeSearch(query).trim().split(/\s+/).filter(Boolean);
  const matches = (text: string) => words.every((word) => normalizeSearch(text).includes(word));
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
  /** Sizes of portions, in `measure`. */
  unitGrams: UnitGrams;
  measure: Measure;
  /** Set for reference values (see lib/food-reference.ts), not for the user's own. */
  referenceId?: number;
}

type Stored = NutritionValues & {
  quantity: string;
  unitGrams?: UnitGrams;
  referenceId?: number;
};

/**
 * Null when everything is empty: no values were entered. A product's values were all
 * confirmed, so its zeros are real (water, diet drinks).
 */
function known(stored: Stored, product: boolean, confirmed = product): KnownValues | null {
  const { quantity, unitGrams, referenceId, calories, protein, carbs, fat } = stored;
  const basis = basisFromText(quantity, product);
  if (!confirmed && !referenceId && !calories && protein + carbs + fat === 0) return null;
  return {
    // Older saved values stored calories that weren't entered as 0.
    values: {
      ...(calories || ((confirmed || referenceId) && calories === 0) ? { calories } : {}),
      protein,
      carbs,
      fat,
    },
    basis,
    unitGrams: sanitizeUnitGrams(unitGrams),
    measure: basis.unit === "ml" ? "ml" : "gram",
    ...(referenceId ? { referenceId } : {}),
  };
}

export const basisOfLog = (log: FoodLog): Basis =>
  basisFromText(log.quantityText, isProductId(log.sourceFoodId));

/** The values of a diary entry, for the quantity it was logged with. */
export function valuesOfLog(log: FoodLog): KnownValues | null {
  const product = isProductId(log.sourceFoodId);
  return known(
    { ...log, quantity: log.quantityText },
    product,
    product && log.calories !== undefined,
  );
}

/**
 * An entry's own values, with the portion sizes of its food. Not when the entry is in grams
 * and the food is now in ml, or the reverse: those sizes are in the other measure.
 */
export function valuesForEditing(log: FoodLog, food: KnownValues | null): KnownValues | null {
  const own = valuesOfLog(log);
  if (!own) return null;
  const measure = isMeasure(own.basis.unit) ? own.basis.unit : (food?.measure ?? "gram");
  return { ...own, measure, unitGrams: food?.measure === measure ? food.unitGrams : {} };
}

/** The reference values of a built-in food, or null when it has no reliable source. */
export function valuesOfReference(foodId: string, unitGrams: UnitGrams = {}): KnownValues | null {
  const reference = foodReference(foodId);
  return reference
    ? {
        values: reference.values,
        basis: { amount: 100, unit: "gram" },
        unitGrams,
        measure: "gram",
        referenceId: reference.fdcId,
      }
    : null;
}

/** The user's saved values, or the reference ones, or else those of the latest entry. */
export function valuesOfFood(
  food: Food,
  saved: Record<string, SavedFoodValue>,
  customFoods: CustomFood[],
  logs: FoodLog[],
): KnownValues | null {
  const stored = food.custom ? customFoods.find((f) => f.id === food.id) : saved[food.id];
  const values = stored && known(stored, food.product !== undefined);
  // Saved together with portion weights only: the values themselves are still the reference's.
  if (values?.referenceId) return valuesOfReference(food.id, values.unitGrams) ?? values;
  if (values) return values;
  const reference = food.custom ? null : valuesOfReference(food.id);
  if (reference) return reference;
  for (const log of recentFoods(
    logs.filter((l) => l.sourceFoodId === food.id && valuesOfLog(l) !== null),
    1,
  )) {
    return valuesOfLog(log);
  }
  return null;
}
