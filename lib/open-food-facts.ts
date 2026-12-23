// Looks up one barcode in Open Food Facts, from the browser. Only the barcode is sent.
// Terms, identification and limits: docs/BARCODE_SCAN.md.

import { parseBarcode } from "./barcode";
import { MAX_FOOD_NAME } from "./foods";
import { toValueText, type ValueText } from "./food-values";

/** Reads must identify the app. Browsers can't set User-Agent; the API accepts this one. */
const APP = "FitOS/1.0 (https://yuval-fit-os.vercel.app)";
const FIELDS =
  "code,product_name,product_name_he,brands,serving_quantity,serving_quantity_unit,nutriments";
const TIMEOUT_MS = 10_000;
/** Their limit is 15 a minute for each user; this stays below it. */
const MAX_PER_MINUTE = 10;

export const productUrl = (barcode: string) =>
  `https://world.openfoodfacts.org/product/${barcode}`;
export const ODBL_URL = "https://opendatacommons.org/licenses/odbl/1-0/";

export interface OffProduct {
  /** Empty when the record has none. */
  name: string;
  brand: string;
  /** Per 100 g or 100 ml. Missing or impossible values are empty, never 0. */
  values: ValueText;
  /** Grams or ml in one serving, as text. */
  serving: string;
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

/** The parts of a record the app uses. Null when it is for another product. */
export function readProduct(barcode: string, raw: unknown): OffProduct | null {
  if (!isRecord(raw) || parseBarcode(String(raw.code ?? "")) !== barcode) return null;
  const nutriments = isRecord(raw.nutriments) ? raw.nutriments : {};
  // Always per 100 g (100 ml for drinks), whatever the label's own basis was.
  const per100 = (key: string, max: number) => {
    const n = amount(nutriments[`${key}_100g`], max);
    return n === undefined ? "" : String(n);
  };
  const unit = text(raw.serving_quantity_unit).toLowerCase();
  const serving = ["", "g", "ml"].includes(unit) ? amount(raw.serving_quantity, 2000) : undefined;
  return {
    name: (text(raw.product_name_he) || text(raw.product_name)).slice(0, MAX_FOOD_NAME),
    brand: text(raw.brands).split(",")[0].slice(0, MAX_FOOD_NAME),
    values: {
      ...toValueText(),
      calories: per100("energy-kcal", 900),
      protein: per100("proteins", 100),
      carbs: per100("carbohydrates", 100),
      fat: per100("fat", 100),
    },
    serving: serving ? String(serving) : "",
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
