// Looks up one barcode in Open Food Facts, from the browser. Only the barcode is sent.
// Terms, identification and limits: docs/BARCODE_SCAN.md.

import { parseBarcode } from "./barcode";
import { MAX_FOOD_NAME } from "./foods";
import type { Measure } from "./food-portions";
import { maxPer100, toValueText, type ValueText } from "./food-values";

/** Reads must identify the app. Browsers can't set User-Agent; the API accepts this one. */
const APP = "FitOS/1.0 (https://yuval-fit-os.vercel.app)";
const FIELDS =
  "code,product_name,product_name_he,brands,quantity,product_quantity,product_quantity_unit," +
  "serving_size,serving_quantity,serving_quantity_unit,nutriments";
const TIMEOUT_MS = 10_000;
/** Their limit is 15 a minute for each user; this stays below it. */
const MAX_PER_MINUTE = 10;

export const productUrl = (barcode: string) =>
  `https://world.openfoodfacts.org/product/${barcode}`;
export const ODBL_URL = "https://opendatacommons.org/licenses/odbl/1-0/";

export interface Size {
  amount: number;
  measure: Measure;
}

export interface OffProduct {
  /** Empty when the record has none. */
  name: string;
  brand: string;
  /** Per 100 of `measure`. Missing or impossible values are empty, never 0. */
  values: ValueText;
  /** Null when the record doesn't tell, or contradicts itself. */
  measure: Measure | null;
  serving: Size | null;
  package: Size | null;
}

export type LookupResult =
  | { status: "found"; product: OffProduct }
  | { status: "missing" }
  | { status: "offline" }
  /** Too many requests, here or there. */
  | { status: "busy" }
  | { status: "failed" };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";

/** A plausible number, rounded. The data is crowd-sourced, and numbers may be strings. */
function amount(value: unknown, max: number): number | undefined {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n * 100) / 100 : undefined;
}

/** The measure in words like "33 cl" or "1 portion (30 g)"; undefined if none or both. */
function measureInText(words: string): Measure | undefined {
  const volume = /\d\s*(ml|cl|dl|l)\b/i.test(words);
  const mass = /\d\s*(mg|g|gr|kg)\b/i.test(words);
  return volume === mass ? undefined : volume ? "ml" : "gram";
}

/**
 * A size, which they normalize to g or ml. Older records lack the unit, so it is then read
 * from the label's words. Without a unit the number is useless.
 */
function size(quantity: unknown, unit: unknown, words: unknown, max: number): Size | null {
  const n = amount(quantity, max);
  const name = text(unit).toLowerCase();
  const measure =
    name === "g" ? "gram" : name === "ml" ? "ml" : name ? undefined : measureInText(text(words));
  return n && measure ? { amount: n, measure } : null;
}

/** The parts of a record the app uses. Null when it is for another product. */
export function readProduct(barcode: string, raw: unknown): OffProduct | null {
  if (!isRecord(raw) || parseBarcode(String(raw.code ?? "")) !== barcode) return null;
  const nutriments = isRecord(raw.nutriments) ? raw.nutriments : {};
  const serving = size(raw.serving_quantity, raw.serving_quantity_unit, raw.serving_size, 2000);
  const pack = size(raw.product_quantity, raw.product_quantity_unit, raw.quantity, 20_000);
  // The `_100g` values are per 100 ml for products sold by volume, and nothing in the record
  // says so (`nutrition_data_per` is "100g" for cola too). Only its sizes tell.
  const measure =
    serving && pack && serving.measure !== pack.measure
      ? null
      : (pack?.measure ?? serving?.measure ?? null);
  const per100 = (key: string, max: number) => {
    const n = amount(nutriments[`${key}_100g`], max);
    return n === undefined ? "" : String(n);
  };
  const max = maxPer100(measure);
  return {
    name: (text(raw.product_name_he) || text(raw.product_name)).slice(0, MAX_FOOD_NAME),
    brand: text(raw.brands).split(",")[0].slice(0, MAX_FOOD_NAME),
    values: {
      ...toValueText(),
      calories: per100("energy-kcal", 900),
      protein: per100("proteins", max),
      carbs: per100("carbohydrates", max),
      fat: per100("fat", max),
    },
    measure,
    serving,
    package: pack,
  };
}

let sentAt: number[] = [];
const answers = new Map<string, LookupResult>();

async function request(barcode: string): Promise<LookupResult> {
  if (!navigator.onLine) return { status: "offline" };
  const now = Date.now();
  sentAt = sentAt.filter((at) => now - at < 60_000);
  if (sentAt.length >= MAX_PER_MINUTE) return { status: "busy" };
  sentAt.push(now);
  try {
    const response = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${barcode}?fields=${FIELDS}`,
      {
        headers: { "X-User-Agent": APP },
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (response.status === 404) return { status: "missing" };
    if (response.status === 429 || response.status === 503) return { status: "busy" };
    if (!response.ok) return { status: "failed" };
    const body: unknown = await response.json();
    if (!isRecord(body)) return { status: "failed" };
    if (body.status === 0) return { status: "missing" };
    const product = readProduct(barcode, body.product);
    return product ? { status: "found", product } : { status: "failed" };
  } catch {
    // Also a timeout, or no route despite `onLine`.
    return { status: navigator.onLine ? "failed" : "offline" };
  }
}

/** Asks once per barcode for as long as the app is open, unless there was no answer. */
export async function lookUpBarcode(barcode: string): Promise<LookupResult> {
  const before = answers.get(barcode);
  if (before) return before;
  const result = await request(barcode);
  if (result.status === "found" || result.status === "missing") answers.set(barcode, result);
  return result;
}
