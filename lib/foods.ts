// The food database as the diary uses it: the built-in library plus personal foods, and
// the values known for each. Pure functions. See docs/FOOD_LOGGING.md.

import { parseBarcode } from "./barcode";
import type { CustomFood, FoodLog, ProductInfo, SavedFoodValue } from "./fitness-types";
import { FOOD_LIBRARY, type FoodCategory } from "./food-library";
import { foodReference, type FoodPortion } from "./food-reference";
import {
  basisFromText,
  FOOD_UNITS,
  isMeasure,
  UNIT_ORDER,
  unitsIn,
  type Basis,
  type FoodUnit,
  type Measure,
  type NutritionValues,
  type UnitGrams,
} from "./food-portions";

import { entryValue, isOwnId, PRODUCT_ID } from "./food-values";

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

/** One saved product per barcode. */
export const productId = (barcode: string) => PRODUCT_ID + barcode;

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

const FINALS: Record<string, string> = { ך: "כ", ם: "מ", ן: "נ", ף: "פ", ץ: "צ" };

/** Spelling that shouldn't matter: קוטג' and קוטג׳, עגבניה and עגבנייה, תפו"א and תפוא. */
export const normalizeSearch = (text: string) =>
  text
    .toLowerCase()
    .replace(/[-־,()/]/g, " ")
    .replace(/['"׳״’”\u0591-\u05c7]/g, "")
    .replace(/[ךםןףץ]/g, (letter) => FINALS[letter])
    .replace(/יי/g, "י")
    .replace(/וו/g, "ו")
    .replace(/\s+/g, " ")
    .trim();

/** How well a food fits the typed words; lower is better, null when one is missing. */
function searchScore(query: string, name: string, others: string): number | null {
  if (!query) return 0;
  const title = normalizeSearch(name);
  if (title === query) return -4;
  if (others.split(",").some((name) => normalizeSearch(name) === query)) return -3;
  const names = title.split(" ");
  const other = normalizeSearch(others).split(" ");
  let score = title.startsWith(`${query} `) ? -2 : title.startsWith(query) ? -1 : 0;
  for (const word of query.split(" ")) {
    // Hebrew joins "in", "the", "and" to the word: בשמן, הודו.
    const inside = (w: string) => /^[בהוכלמש]/.test(w) && w.slice(1).startsWith(word);
    if (names.includes(word)) continue;
    if (names.some((w) => w.startsWith(word)) || other.includes(word)) score += 1;
    else if (other.some((w) => w.startsWith(word))) score += 1.5;
    else if (names.some(inside)) score += 2;
    else if (word.length > 2 && [...names, ...other].some((w) => w.includes(word))) score += 3;
    else return null;
  }
  return score;
}

/** Personal foods first, then the library. The best matches come first. */
export function searchFoods(
  query: string,
  filter: Exclude<FoodFilter, "recent">,
  customFoods: CustomFood[],
  isFavorite: (id: string) => boolean,
): Food[] {
  const words = normalizeSearch(query);
  const best = <T>(items: T[], score: (item: T) => number | null): T[] =>
    items
      .flatMap((item) => {
        const n = score(item);
        return n === null ? [] : [{ item, n }];
      })
      .sort((a, b) => a.n - b.n)
      .map(({ item }) => item);
  const custom =
    filter === "all" || filter === "custom" || filter === "favorites"
      ? best(customFoods, (f) => searchScore(words, f.name, "")).map(customFood)
      : [];
  const offered = FOOD_LIBRARY.filter((item) =>
    filter === "favorites"
      ? isFavorite(item.id)
      : !item.hidden && (filter === "all" || filter === item.category),
  );
  const library = best(offered, (item) =>
    searchScore(words, item.nameHe, `${item.aliases ?? ""},${item.nameEn ?? ""}`),
  ).map((item) => LIBRARY.get(item.id)!);
  return [
    ...(filter === "favorites" ? custom.filter((f) => isFavorite(f.id)) : custom),
    ...library,
  ];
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
  /** Those of `unitGrams` that come from the food's source and not from the user. */
  sourceGrams?: UnitGrams;
  /** Set for reference values (see lib/food-reference.ts), not for the user's own. */
  referenceId?: number;
}

type Stored = NutritionValues & {
  quantity: string;
  unitGrams?: UnitGrams;
  referenceId?: number;
};

/**
 * Null when everything is empty: no values were entered. `confirmed`: the calories are
 * known to have been entered, so zeros are real (water, diet drinks).
 */
function known(stored: Stored, ml: boolean, confirmed = false): KnownValues | null {
  const { quantity, referenceId, calories, protein, carbs, fat } = stored;
  const unitGrams = sanitizeUnitGrams(stored.unitGrams);
  let basis = basisFromText(quantity, ml);
  // Spoons and packages used to be words like any other, whose weight was that of a serving.
  if (
    ["tablespoon", "teaspoon", "package"].includes(basis.unit) &&
    !unitGrams[basis.unit] &&
    unitGrams.serving
  ) {
    basis = { amount: 1, unit: "serving", text: quantity };
  }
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
    unitGrams,
    measure: basis.unit === "ml" ? "ml" : "gram",
    ...(referenceId ? { referenceId } : {}),
  };
}

/** Personal foods and products are in grams or in ml. */
const readsMl = (id?: string) =>
  isOwnId(id) || (id !== undefined && sourcePortions(id).some((p) => p.unit === "ml"));

export const basisOfLog = (log: FoodLog): Basis =>
  basisFromText(log.quantityText, readsMl(log.sourceFoodId));

/** The values of a diary entry, for the quantity it was logged with. */
export function valuesOfLog(log: FoodLog): KnownValues | null {
  const calories = entryValue(log, "calories") ?? undefined;
  return known(
    { ...log, calories, quantity: log.quantityText },
    readsMl(log.sourceFoodId),
    calories !== undefined,
  );
}

/** The portions the source gives for a built-in food. */
export const sourcePortions = (foodId: string): FoodPortion[] =>
  foodReference(foodId)?.portions ?? [];

const sourceSizes = (foodId: string): UnitGrams =>
  Object.fromEntries(sourcePortions(foodId).flatMap((p) => (p.grams ? [[p.unit, p.grams]] : [])));

/**
 * The user's values for a built-in food, with the source's portion sizes where the user has
 * none. When the values are for a portion, that portion is the user's own, of unknown size.
 */
function withSource(own: KnownValues, foodId: string): KnownValues {
  const sourceGrams = sourceSizes(foodId);
  if (own.basis.unit !== "ml") delete sourceGrams[own.basis.unit];
  for (const unit of Object.keys(own.unitGrams) as FoodUnit[]) delete sourceGrams[unit];
  return {
    ...own,
    measure: "gram",
    unitGrams: { ...sourceGrams, ...own.unitGrams },
    sourceGrams,
  };
}

/** The units to offer for a food: those that suit it, and any that are already in use. */
export function unitsOfFood(
  food: Food | undefined,
  known: KnownValues | null,
  current: FoodUnit,
): FoodUnit[] {
  const portions = food && !food.custom ? sourcePortions(food.id) : [];
  if (!food || food.custom || !foodReference(food.id)) return unitsIn(known?.measure ?? "gram");
  const units = new Set<FoodUnit>(["gram", current, ...portions.map((p) => p.unit)]);
  if (known) {
    units.add(known.basis.unit);
    for (const unit of Object.keys(known.unitGrams) as FoodUnit[]) units.add(unit);
  }
  // A plate or a bowl, weighed by the user. Liquids have ml for that.
  if (!units.has("ml")) units.add("serving");
  return UNIT_ORDER.filter((unit) => units.has(unit));
}

/**
 * An entry's own values, with the portion sizes of its food. Not when the entry is in grams
 * and the food is now in ml, or the reverse: those sizes are in the other measure. The size
 * of the entry's own unit is the one it was logged with, never a later or assumed one.
 */
export function valuesForEditing(log: FoodLog, food: KnownValues | null): KnownValues | null {
  const own = valuesOfLog(log);
  if (!own) return null;
  const { unit } = own.basis;
  if (isMeasure(unit) && unit !== food?.measure && !food?.unitGrams[unit]) {
    return { ...own, measure: unit, unitGrams: {} };
  }
  const unitGrams = { ...food?.unitGrams };
  if (!isMeasure(unit)) {
    if (log.unitSize && log.unitSize > 0) unitGrams[unit] = log.unitSize;
    else if (food?.sourceGrams?.[unit]) delete unitGrams[unit];
  }
  return { ...own, measure: food?.measure ?? "gram", unitGrams };
}

/** The reference values of a built-in food, or null when it has no reliable source. */
export function valuesOfReference(foodId: string, unitGrams: UnitGrams = {}): KnownValues | null {
  const reference = foodReference(foodId);
  if (!reference) return null;
  return withSource(
    {
      values: reference.values,
      basis: { amount: 100, unit: "gram" },
      unitGrams,
      measure: "gram",
      referenceId: reference.fdcId,
    },
    foodId,
  );
}

/** The user's saved values, or the reference ones, or else those of the latest entry. */
export function valuesOfFood(
  food: Food,
  saved: Record<string, SavedFoodValue>,
  customFoods: CustomFood[],
  logs: FoodLog[],
): KnownValues | null {
  const stored = food.custom ? customFoods.find((f) => f.id === food.id) : saved[food.id];
  // Personal foods leave out calories that weren't entered.
  const confirmed =
    food.product !== undefined || (food.custom && stored?.calories !== undefined);
  const values = stored && known(stored, readsMl(food.id), confirmed);
  // Saved together with portion weights only: the values themselves are still the reference's.
  if (values?.referenceId) return valuesOfReference(food.id, values.unitGrams) ?? values;
  if (values) return food.custom ? values : withSource(values, food.id);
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
