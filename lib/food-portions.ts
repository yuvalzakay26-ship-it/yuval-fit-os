// Quantities and the nutrition arithmetic. Pure functions. See docs/FOOD_LOGGING.md.
//
// Every food has values for one reference quantity (the basis), e.g. 100 grams. Other
// quantities are scaled from it. Different units convert only through a weight the user
// gave, or the food's source ("a slice is 30 g"); without one there is no result, never a
// guess. That includes grams and millilitres: only a liquid's own source gives its density.

/** What values and portion sizes are measured in. */
export type Measure = "gram" | "ml";
export type FoodUnit =
  | Measure
  | "unit"
  | "slice"
  | "cup"
  | "tablespoon"
  | "teaspoon"
  | "serving"
  | "package";

export const FOOD_UNITS: Record<FoodUnit, { one: string; many: string }> = {
  gram: { one: "גרם", many: "גרם" },
  ml: { one: "מ״ל", many: "מ״ל" },
  unit: { one: "יחידה", many: "יחידות" },
  slice: { one: "פרוסה", many: "פרוסות" },
  cup: { one: "כוס", many: "כוסות" },
  tablespoon: { one: "כף", many: "כפות" },
  teaspoon: { one: "כפית", many: "כפיות" },
  serving: { one: "מנה", many: "מנות" },
  package: { one: "אריזה", many: "אריזות" },
};
/** Every unit, in the order they are shown. */
export const UNIT_ORDER = Object.keys(FOOD_UNITS) as FoodUnit[];
/** All units, with the one measure the food is in. */
export const unitsIn = (measure: Measure): FoodUnit[] =>
  UNIT_ORDER.filter((unit) => !isMeasure(unit) || unit === measure);
export const isMeasure = (unit: FoodUnit): unit is Measure => unit === "gram" || unit === "ml";

const WORDS: Record<string, FoodUnit> = {
  "ג": "gram",
  "ג׳": "gram",
  "ג'": "gram",
  "גר": "gram",
  "גר׳": "gram",
  "גר'": "gram",
  g: "gram",
  ...Object.fromEntries(
    UNIT_ORDER.flatMap((unit) => [
      [FOOD_UNITS[unit].one, unit],
      [FOOD_UNITS[unit].many, unit],
    ]),
  ),
};

export interface NutritionValues {
  /** Undefined when it was never entered, which isn't 0. */
  calories?: number;
  protein: number;
  carbs: number;
  fat: number;
}

/** The quantity some values are for. */
export interface Basis {
  amount: number;
  unit: FoodUnit;
  /** The words it was saved with; kept while the quantity stays the same. */
  text?: string;
}

/** Grams in one of a unit (ml, for a food measured in ml). */
export type UnitGrams = Partial<Record<FoodUnit, number>>;

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** A typed non-negative number, with a dot or a comma; undefined for anything else. */
export function parseDecimal(text: string): number | undefined {
  const value = text.trim().replace(",", ".");
  return /^(\d+\.?\d*|\.\d+)$/.test(value) ? Number(value) : undefined;
}

export function formatQuantity(amount: number, unit: FoodUnit): string {
  return `${round2(amount)} ${amount > 1 ? FOOD_UNITS[unit].many : FOOD_UNITS[unit].one}`;
}

export const formatOneDecimal = (n: number) =>
  (Math.round(n * 10) / 10).toLocaleString("en-US");

/** "200 גרם", "2 פרוסות", "כוס" or "מנה אחת". Null for other words. */
export function parseQuantity(text: string): { amount: number; unit: FoodUnit } | null {
  const match = /^(\d+(?:[.,]\d+)?)?\s*(\D+?)( אחת)?$/.exec(text.trim());
  if (!match) return null;
  const unit = Object.hasOwn(WORDS, match[2]) ? WORDS[match[2]] : undefined;
  if (!unit || (match[1] && match[3])) return null;
  const amount = match[1] ? parseDecimal(match[1]) : isMeasure(unit) ? undefined : 1;
  return amount ? { amount, unit } : null;
}

/**
 * The basis for saved words. Words we can't read ("חצי צלחת") count as one serving. So does
 * "200 מ״ל", unless the food can be measured in ml.
 */
export function basisFromText(text: string, ml = false): Basis {
  const read = parseQuantity(text);
  const known = read && (ml || read.unit !== "ml");
  return { ...(known ? read : { amount: 1, unit: "serving" as const }), text };
}

/** Units whose size, in `measure`, is needed to go from the basis to `unit`. */
export function missingWeights(
  basis: Basis,
  unit: FoodUnit,
  sizes: UnitGrams,
  measure: Measure = "gram",
): FoodUnit[] {
  if (unit === basis.unit) return [];
  return [unit, basis.unit].filter((u) => u !== measure && !(sizes[u]! > 0));
}

/** The values of `amount` × `unit`, or null when a weight is missing. */
export function scaleNutrition(
  values: NutritionValues,
  basis: Basis,
  amount: number,
  unit: FoodUnit,
  sizes: UnitGrams = {},
  measure: Measure = "gram",
): NutritionValues | null {
  if (!(basis.amount > 0) || !(amount > 0)) return null;
  if (missingWeights(basis, unit, sizes, measure).length > 0) return null;
  const size = (u: FoodUnit) => (unit === basis.unit || u === measure ? 1 : sizes[u]!);
  const factor = (amount * size(unit)) / (basis.amount * size(basis.unit));
  return {
    ...(values.calories !== undefined ? { calories: round2(values.calories * factor) } : {}),
    protein: round2(values.protein * factor),
    carbs: round2(values.carbs * factor),
    fat: round2(values.fat * factor),
  };
}
