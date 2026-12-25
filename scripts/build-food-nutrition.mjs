// Regenerates lib/food-nutrition.ts: nutrition values per 100 g and portion weights from USDA
// FoodData Central (public domain, CC0). A development tool; the app itself makes no requests.
//
//   1. Download the JSON files of "SR Legacy", "Survey (FNDDS)" and "Foundation" from
//      https://fdc.nal.usda.gov/download-datasets and unzip them into one folder.
//   2. node scripts/build-food-nutrition.mjs <folder>
//
// scripts/food-usda-map.json decides which record and portions each food uses. A portion that
// isn't in the food's own record is an error. See docs/FOOD_DATABASE.md.
import fs from "node:fs";
import path from "node:path";

const folder = process.argv[2];
if (!folder) throw new Error("usage: node scripts/build-food-nutrition.mjs <folder>");
const map = JSON.parse(fs.readFileSync("scripts/food-usda-map.json", "utf8"));

const DATASETS = {
  SRLegacyFoods: "SR Legacy",
  SurveyFoods: "FNDDS",
  FoundationFoods: "Foundation",
};
const NUTRIENTS = { calories: 1008, protein: 1003, carbs: 1005, fat: 1004 };
/** US customary volumes in ml, which the records' cups and spoons are. */
const ML = { cup: 236.588, tablespoon: 14.787, teaspoon: 4.929, "fl oz": 29.574, quart: 946.353 };
const WORDS = {
  cup: /\bcups?\b/i,
  tablespoon: /\b(tbsp|tablespoons?)\b/i,
  teaspoon: /\b(tsp|teaspoons?)\b/i,
  slice: /\b(slices?|wedge)\b/i,
};
const round = (n, digits) => Number(n.toFixed(digits));

const wanted = new Set(Object.values(map).map(([fdcId]) => fdcId));
const records = new Map();
const files = fs
  .readdirSync(folder, { recursive: true })
  .map(String)
  .filter((f) => f.endsWith(".json"));
for (const file of files) {
  const [[key, foods]] = Object.entries(JSON.parse(fs.readFileSync(path.join(folder, file), "utf8")));
  if (!DATASETS[key]) continue;
  for (const food of foods) {
    if (!wanted.has(food?.fdcId)) continue;
    const amounts = Object.fromEntries(
      food.foodNutrients.filter((n) => n.nutrient).map((n) => [n.nutrient.id, n.amount]),
    );
    // "0.5" + "cup, sliced", or in FNDDS all in one text: "1 cup, sliced".
    const portions = (food.foodPortions ?? []).map((p) => {
      const unit = p.measureUnit?.name === "undetermined" ? "" : (p.measureUnit?.name ?? "");
      const modifier = /^\d+$/.test(p.modifier ?? "") ? "" : (p.modifier ?? "");
      return {
        amount: p.amount ?? p.value ?? 1,
        text: `${unit} ${modifier} ${p.portionDescription ?? ""}`.trim().replace(/^1 /, ""),
        grams: p.gramWeight,
      };
    });
    records.set(food.fdcId, {
      dataset: DATASETS[key],
      description: food.description,
      amounts,
      portions,
    });
  }
}

/** How many of a unit a portion is: "2 tbsp" may be the amount or inside the text. */
function counts({ amount, text }) {
  const inner = /(\d+)(?:\/(\d+))?\s*(?:cups?|tbsp|tablespoons?)\b/i.exec(text);
  return inner ? [amount, (amount * inner[1]) / (inner[2] ?? 1)] : [amount];
}

/** Grams in 1 ml, from the record's own volume. */
function density(id, portions) {
  for (const unit of ["cup", "quart", "fl oz"]) {
    for (const { amount, text, grams } of portions) {
      if (unit === "fl oz") {
        // Not restaurant drinks: their weight is without the ice.
        const ounces = /^fl oz\b/i.test(text)
          ? 1
          : /\b(can|bottle)\b/i.test(text) && /([\d.]+) fl oz/i.exec(text)?.[1];
        if (ounces) return grams / (amount * ounces * ML[unit]);
      } else if (new RegExp(`^${unit}(, fluid.*| \\(?8 fl oz\\)?)?$`, "i").test(text)) {
        return grams / (amount * ML[unit]);
      }
    }
  }
  throw new Error(`${id}: no volume in its record`);
}

/** Portions as [unit, grams, note]. Grams are 0 when only the user can know them. */
function portionsOf(id, spec, { portions }) {
  const out = [];
  for (const [unit, value] of Object.entries(spec)) {
    if (unit === "ml") {
      const grams = round(density(id, portions), 3);
      if (grams < 0.85 || grams > 1.12) throw new Error(`${id}: 1 ml weighs ${grams} g?`);
      out.push(["ml", grams]);
    } else if (value === true) {
      out.push([unit, 0]);
    } else if (value === "volume") {
      // A spoon of a liquid or a smooth spread, from a larger volume in the same record.
      const from = portions.find((p) => WORDS.tablespoon.test(p.text) && unit === "teaspoon");
      const grams = from
        ? (from.grams / counts(from).at(-1)) * (ML.teaspoon / ML.tablespoon)
        : density(id, portions) * ML[unit];
      out.push([unit, round(grams, 1)]);
    } else {
      const [grams, note] = value;
      const found = portions.some(
        (p) =>
          (WORDS[unit]
            ? WORDS[unit].test(p.text)
            : unit === "serving" || !/\b(cup|tbsp|tsp|tablespoon|teaspoon)\b/i.test(p.text)) &&
          counts(p).some((n) => n > 0 && round(p.grams / n, 2) === grams),
      );
      if (!found) throw new Error(`${id}: no ${unit} of ${grams} g in its record`);
      out.push(note ? [unit, grams, note] : [unit, grams]);
    }
  }
  return out;
}

const lines = Object.entries(map).map(([id, [fdcId, state, form, spec = {}]]) => {
  const record = records.get(fdcId);
  if (!record) throw new Error(`${id}: FDC record ${fdcId} not found`);
  const values = Object.entries(NUTRIENTS).map(([name, nutrient]) => {
    const amount = record.amounts[nutrient];
    if (!(amount >= 0)) throw new Error(`${id}: no ${name} in FDC record ${fdcId}`);
    return amount;
  });
  const description = record.description.replace(/ \(Includes foods for USDA's .*\)$/, "").trim();
  return `  ${JSON.stringify(id)}: ${JSON.stringify([fdcId, record.dataset, state, form, ...values, description, portionsOf(id, spec, record)])},`;
});

fs.writeFileSync(
  "lib/food-nutrition.ts",
  `// GENERATED by scripts/build-food-nutrition.mjs. Don't edit by hand.
// Source: U.S. Department of Agriculture, Agricultural Research Service, FoodData Central,
// fdc.nal.usda.gov. Public domain (CC0 1.0). See docs/FOOD_DATABASE.md.

import type { FoodUnit } from "./food-portions";
import type { FoodState } from "./food-reference";

/**
 * Food id → FDC id, dataset, state, Hebrew form, then kcal, protein, carbs and fat per 100 g,
 * the record's name, and portions: unit, grams in one (0 when unknown), which one it is.
 */
export const FOOD_NUTRITION: Record<
  string,
  [
    fdcId: number,
    dataset: string,
    state: FoodState,
    form: string,
    calories: number,
    protein: number,
    carbs: number,
    fat: number,
    description: string,
    portions: Array<[unit: FoodUnit, grams: number, note?: string]>,
  ]
> = {
${lines.join("\n")}
};
`,
);
console.log(`${lines.length} foods`);
