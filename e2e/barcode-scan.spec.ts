import { test, expect, type Page } from "@playwright/test";
import { isStoreBarcode, parseBarcode } from "../lib/barcode";
import type { FoodLog } from "../lib/fitness-types";
import { basisFromText, scaleNutrition } from "../lib/food-portions";
import { looksWrong } from "../lib/food-values";
import { sanitizeProducts, valuesForEditing, valuesOfLog } from "../lib/foods";
import { readProduct } from "../lib/open-food-facts";
import { seedWelcomeSeen } from "./fixtures";

// Barcode scanning and products (docs/BARCODE_SCAN.md), with a fake camera and reader. Open
// Food Facts is always faked too: tests must not use their server.
const CODE = "7290110324773";

test("only valid product barcodes are accepted", () => {
  for (const code of [CODE, "3017620422003", "96385074"]) {
    expect(parseBarcode(code)).toBe(code);
  }
  // UPC-A is the same number with a leading zero.
  expect(parseBarcode("036000291452")).toBe("0036000291452");
  expect(["2912345678906", "0212345678909", "20123451"].every(isStoreBarcode)).toBe(true);
  expect([CODE, "0036000291452", "96385074"].some(isStoreBarcode)).toBe(false);
  expect(parseBarcode(" 7290-1103 24773 ")).toBe(CODE);
  for (const bad of ["", "7290110324774", "729011032477", "https://example.com", "72901103247731"]) {
    expect(parseBarcode(bad), bad).toBeNull();
  }
});

type Fake = { requests: MediaStreamConstraints[]; tracks: MediaStreamTrack[]; value: string; allow?: () => void };
declare global {
  interface Window {
    fake: Fake;
  }
}

const RECORD = {
  code: CODE,
  product_name: "Boisson proteine",
  product_name_he: "משקה חלבון בטעם וניל",
  brands: "Tnuva, GO",
  serving_quantity: 340,
  serving_quantity_unit: "g",
  nutriments: { "energy-kcal_100g": 67, proteins_100g: 7.4, carbohydrates_100g: 5, fat_100g: 1.9, fat_serving: 6.46 },
};

test("a record is read strictly: unknown isn't zero, and units are per 100", () => {
  expect(readProduct(CODE, RECORD)).toEqual({
    name: "משקה חלבון בטעם וניל",
    brand: "Tnuva",
    values: { calories: "67", protein: "7.4", carbs: "5", fat: "1.9" },
    measure: "gram",
    serving: { amount: 340, measure: "gram" },
    package: null,
  });
  expect(readProduct(CODE, { ...RECORD, code: "3017620422003" })).toBeNull();
  const odd = readProduct(CODE, {
    code: CODE,
    serving_quantity: 1,
    serving_quantity_unit: "bottle",
    nutriments: { "energy-kcal_100g": 2800, energy_100g: 280, proteins_100g: "4.30000019", carbohydrates_100g: 0, fat_serving: 3 },
  })!;
  expect(odd).toEqual({ name: "", brand: "", values: { calories: "", protein: "4.3", carbs: "0", fat: "" }, measure: null, serving: null, package: null });
  expect(looksWrong({ calories: 67, protein: 7.4, carbs: 5, fat: 1.9 })).toBe(false);
  expect(looksWrong({ calories: 280, protein: 7.4, carbs: 5, fat: 1.9 })).toBe(true);
});

test("the measure comes from the record's sizes, and is never guessed", () => {
  const of = (extra: object) => {
    const { measure, serving, package: pack } = readProduct(CODE, { code: CODE, nutrition_data_per: "100g", ...extra })!;
    return [measure, serving?.amount, pack?.amount];
  };
  expect(of({ product_quantity: 330, product_quantity_unit: "ml", serving_quantity: "250", serving_quantity_unit: "ml" })).toEqual(["ml", 250, 330]);
  expect(of({ product_quantity: 400, product_quantity_unit: "g" })).toEqual(["gram", undefined, 400]);
  // Older records have no unit fields.
  expect(of({ product_quantity: 1500, quantity: "1.5 L" })).toEqual(["ml", undefined, 1500]);
  expect(of({ serving_quantity: 30, serving_size: "1 portion (30 g)" })).toEqual(["gram", 30, undefined]);
  // A unit without a size, no unit, both, or a contradiction: unknown.
  expect(of({ serving_quantity_unit: "g" })).toEqual([null, undefined, undefined]);
  expect(of({ product_quantity: 330 })).toEqual([null, undefined, undefined]);
  expect(of({ serving_quantity: 30, serving_size: "30 g (200 ml)" })).toEqual([null, undefined, undefined]);
  expect(of({ product_quantity: 330, product_quantity_unit: "ml", serving_quantity: 340, serving_quantity_unit: "g" })).toEqual([null, 340, 330]);
});

test("grams and millilitres never convert into each other", () => {
  const values = { calories: 42, protein: 0, carbs: 10.6, fat: 0 };
  const per100 = { amount: 100, unit: "ml" } as const;
  expect(scaleNutrition(values, per100, 330, "ml", {}, "ml")).toMatchObject({ calories: 138.6 });
  expect(scaleNutrition(values, per100, 2, "package", { package: 330 }, "ml")).toMatchObject({ calories: 277.2 });
  for (const measure of ["gram", "ml"] as const) {
    expect(scaleNutrition(values, per100, 330, "gram", { serving: 330 }, measure)).toBeNull();
    expect(scaleNutrition(values, { amount: 100, unit: "gram" }, 330, "ml", { serving: 330 }, measure)).toBeNull();
  }

  const log = (quantityText: string, sourceFoodId?: string) =>
    ({ id: "l", date: "2026-01-01", mealType: "snack", foodName: "x", quantityText, ...values, sourceFoodId }) as FoodLog;
  const id = `barcode-${CODE}`;
  const food = { values, basis: per100, measure: "ml", unitGrams: { serving: 250 } } as const;
  // Sizes in ml aren't used for an entry in grams.
  expect(valuesForEditing(log("340 גרם", id), food)).toMatchObject({ measure: "gram", unitGrams: {} });
  expect(valuesForEditing(log("1 מנה", id), food)).toMatchObject({ measure: "ml", unitGrams: { serving: 250 } });
  // Free text of other foods is read as before.
  expect(valuesOfLog(log("200 מ״ל"))!.basis).toEqual({ amount: 1, unit: "serving", text: "200 מ״ל" });
  expect(basisFromText("200 מ״ל", true)).toEqual({ amount: 200, unit: "ml", text: "200 מ״ל" });
});

const PRODUCTS = "yfos:barcode-products:v1";
const LOGS = "yfos:foodLogs";
const product = (extra = {}) => ({
  id: `barcode-${CODE}`,
  name: "משקה וניל",
  quantity: "100 גרם",
  calories: 67,
  protein: 7.4,
  carbs: 5,
  fat: 1.9,
  unitGrams: { serving: 340 },
  createdAt: "2026-01-01T00:00:00.000Z",
  product: { barcode: CODE, source: "openfoodfacts" },
  ...extra,
});

test("stored products need a matching, valid barcode", () => {
  expect(sanitizeProducts([product()])).toEqual([product()]);
  expect(
    sanitizeProducts([product({ id: "x" }), product({ product: undefined }), product({ protein: -1 }), null]),
  ).toEqual([]);
});

/** Answers instead of Open Food Facts, and keeps what was asked. */
const asked: Array<{ url: string; method: string; body: string | null; headers: Record<string, string> }> = [];
let answer: { status: number; json: unknown } | "down";
async function fakeOff(page: Page) {
  await page.context().route("https://world.openfoodfacts.org/**", async (route) => {
    const r = route.request();
    if (r.method() !== "OPTIONS") {
      asked.push({ url: r.url(), method: r.method(), body: r.postData(), headers: r.headers() });
    }
    if (answer === "down") return route.abort();
    await route.fulfill({
      status: answer.status,
      json: answer.json,
      headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "X-User-Agent" },
    });
  });
}
test.beforeEach(() => {
  asked.length = 0;
  answer = { status: 200, json: { status: 1, product: RECORD } };
});
const read = (page: Page, key: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), key);
const type = async (page: Page, code: string) => {
  await page.getByLabel("או הקלדת המספר").fill(code);
  await page.getByRole("button", { name: "אישור" }).click();
};
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const CONFIRM = "הערכים נכונים, המשך לכמות";

async function open(page: Page, mode: "ok" | "denied" | "pending" | "unsupported") {
  await seedWelcomeSeen(page);
  await page.addInitScript((m) => {
    const fake: Fake = { requests: [], tracks: [], value: "" };
    window.fake = fake;
    const camera = () => {
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d")!;
      setInterval(() => context.fillRect(0, 0, 9, 9), 50);
      const stream = canvas.captureStream();
      fake.tracks.push(...stream.getTracks());
      return stream;
    };
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      fake.requests.push(constraints!);
      if (m === "denied") throw new DOMException("", "NotAllowedError");
      if (m === "pending") await new Promise<void>((resolve) => (fake.allow = resolve));
      return camera();
    };
    const Detector = class {
      static getSupportedFormats = async () => ["ean_13", "qr_code"];
      detect = async () => (fake.value ? [{ rawValue: fake.value }] : []);
    };
    Object.defineProperty(window, "BarcodeDetector", {
      value: m === "unsupported" ? undefined : Detector,
    });
  }, mode);
  await fakeOff(page);
  await page.goto("/nutrition/add?date=2026-01-05");
  await page.getByRole("button", { name: "סריקת ברקוד" }).click();
  await expect(page.getByRole("heading", { name: "סריקת ברקוד" })).toBeVisible();
}
const start = (page: Page) => page.getByRole("button", { name: "הפעלת מצלמה" }).click();
const live = (page: Page) =>
  page.evaluate(() => window.fake.tracks.map((t) => t.readyState));
const requests = (page: Page) => page.evaluate(() => window.fake.requests);

test("scan, check, log, then again without a connection", async ({ page, context }) => {
  await open(page, "ok");
  expect(await requests(page)).toHaveLength(0);
  const origin = new URL(page.url()).origin;
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET" || new URL(r.url()).origin !== origin) sent.push(r.url());
  });

  await start(page);
  await expect(page.getByText("כוון את הברקוד")).toBeVisible();
  expect((await requests(page))[0]).toMatchObject({ audio: false, video: { facingMode: { ideal: "environment" } } });
  expect(await live(page)).toEqual(["live"]);
  // A misread is ignored.
  await page.evaluate(() => (window.fake.value = "7290110324774"));
  await page.waitForTimeout(400);
  expect(asked).toHaveLength(0);

  await page.evaluate((code) => (window.fake.value = code), CODE);
  await expect(page.getByRole("heading", { name: "בדיקה מול התווית" })).toBeVisible();
  expect(await live(page)).toEqual(["ended"]);
  // One identified read, holding the barcode and nothing personal.
  expect(asked).toHaveLength(1);
  expect(asked[0]).toMatchObject({ method: "GET", body: null });
  expect(new URL(asked[0].url).pathname).toBe(`/api/v2/product/${CODE}`);
  expect([...new URL(asked[0].url).searchParams.keys()]).toEqual(["fields"]);
  expect(asked[0].headers["x-user-agent"]).toMatch(/^FitOS\//);
  expect(asked[0].headers.cookie).toBeUndefined();
  expect(sent.every((url) => url.startsWith("https://world.openfoodfacts.org/api/v2/product/"))).toBe(true);

  await expect(page.getByLabel("שם המאכל")).toHaveValue("משקה חלבון בטעם וניל");
  await expect(page.getByTestId("barcode")).toContainText(`Tnuva · ברקוד ${CODE}`);
  await expect(page.getByTestId("off-credit").getByRole("link")).toHaveCount(2);
  expect(await read(page, PRODUCTS)).toBeNull();

  // Correct a value from the label, then the usual quantity step.
  await page.locator("#food-protein").fill("7.5");
  await button(page, CONFIRM).click();
  await expect(page.getByTestId("off-credit")).toContainText("עם תיקונים שלך");
  await button(page, "מנה").click();
  await expect(page.getByTestId("food-preview")).toContainText("228");
  await button(page, "שמירה ליומן").click();
  await expect(page).toHaveURL(/\/nutrition\?date=2026-01-05$/);
  expect(await read(page, PRODUCTS)).toMatchObject([
    { id: `barcode-${CODE}`, protein: 7.5, unitGrams: { serving: 340 }, product: { barcode: CODE, source: "openfoodfacts", corrected: true } },
  ]);
  expect(await read(page, "yfos:custom-foods:v1")).toBeNull();
  expect(await read(page, LOGS)).toMatchObject([
    { date: "2026-01-05", sourceFoodId: `barcode-${CODE}`, quantityText: "1 מנה", calories: 227.8, protein: 25.5 },
  ]);

  // Saved: no lookup and no connection needed.
  await page.goto("/nutrition/add");
  await expect(page.getByTestId("food-results")).toContainText("משקה חלבון בטעם וניל");
  await context.setOffline(true);
  await page.getByRole("button", { name: "סריקת ברקוד" }).click();
  await type(page, CODE);
  await expect(page.getByTestId("food-preview")).toBeVisible();
  expect(asked).toHaveLength(1);
  // Back leads to the database, not to the scanner.
  await button(page, "חזרה").click();
  await expect(page.getByRole("searchbox")).toBeVisible();
});

test("a drink is measured in ml, with its serving and package", async ({ page }) => {
  const cola = {
    code: CODE,
    product_name: "Cola",
    product_quantity: 1500,
    product_quantity_unit: "ml",
    serving_quantity: 250,
    serving_quantity_unit: "ml",
    nutriments: { "energy-kcal_100g": 42, proteins_100g: 0, carbohydrates_100g: 10.6, fat_100g: 0 },
  };
  answer = { status: 200, json: { status: 1, product: cola } };
  await open(page, "ok");
  await type(page, CODE);
  await expect(button(page, "100 מ״ל")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("מ״ל במנה אחת")).toHaveValue("250");
  await expect(page.getByLabel("מ״ל באריזה שלמה")).toHaveValue("1500");
  // The sizes are in ml, so they are gone in grams.
  await button(page, "100 גרם").click();
  await expect(page.getByLabel("גרם במנה אחת")).toHaveValue("");
  await button(page, "100 מ״ל").click();
  await expect(page.getByLabel("מ״ל במנה אחת")).toHaveValue("250");
  await button(page, CONFIRM).click();

  const preview = page.getByTestId("food-preview");
  await expect(preview).toContainText("לפי 100 מ״ל");
  await expect(button(page, "גרם")).toHaveCount(0);
  await button(page, "אריזה").click();
  await expect(preview).toContainText("630");
  await button(page, "מנה").click();
  await expect(preview).toContainText("105");
  await button(page, "כוס").click();
  await expect(page.getByLabel("כמה מ״ל יש בכוס?")).toBeVisible();
  await expect(button(page, "שמירה ליומן")).toBeDisabled();
  await button(page, "מ״ל").click();
  await button(page, "330").click();
  await page.screenshot({ path: "qa/screens/barcode-ml.png", animations: "disabled", fullPage: true });
  await button(page, "שמירה ליומן").click();
  await expect(page.getByText("330 מ״ל").first()).toBeVisible();
  expect(await read(page, LOGS)).toMatchObject([{ quantityText: "330 מ״ל", calories: 138.6, carbs: 34.98 }]);
  const [saved] = await read(page, PRODUCTS);
  expect(saved).toMatchObject({ quantity: "100 מ״ל", unitGrams: { serving: 250, package: 1500 }, product: { source: "openfoodfacts" } });
  expect(saved.product.corrected).toBeUndefined();
});

test("a product saved in grams can move to ml, and its entries stay as they were", async ({ page }) => {
  await open(page, "ok");
  const entry = {
    id: "old", date: "2026-01-05", mealType: "snack", foodName: "משקה וניל", quantityText: "340 גרם",
    calories: 227.8, protein: 25.16, carbs: 17, fat: 6.46, sourceFoodId: `barcode-${CODE}`,
  };
  await page.evaluate(
    ([p, l, products, logs]) => {
      localStorage.setItem(p, products);
      localStorage.setItem(l, logs);
    },
    [PRODUCTS, LOGS, JSON.stringify([product({ unitGrams: { serving: 340, cup: 200 } })]), JSON.stringify([entry])],
  );
  await page.goto(`/nutrition/add?editFood=barcode-${CODE}`);
  await expect(button(page, "100 גרם")).toHaveAttribute("aria-pressed", "true");
  await button(page, "100 מ״ל").click();
  await page.getByLabel("מ״ל במנה אחת").fill("330");
  await button(page, "שמירת המאכל").click();
  await expect.poll(() => read(page, PRODUCTS)).toMatchObject([{ quantity: "100 מ״ל", unitGrams: { serving: 330 } }]);
  expect((await read(page, PRODUCTS))[0].unitGrams).toEqual({ serving: 330 });
  expect(await read(page, LOGS)).toEqual([entry]);

  // A new entry doesn't start from the old one's grams.
  await page.goto(`/nutrition/add?foodId=barcode-${CODE}`);
  await expect(button(page, "מ״ל")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("כמות", { exact: true })).toHaveValue("100");
  // The old entry still opens, and saves, in grams.
  await page.goto("/nutrition/add?edit=old&date=2026-01-05");
  await expect(button(page, "גרם")).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "מ״ל")).toHaveCount(0);
  await button(page, "שמירת שינויים").click();
  await expect(page).toHaveURL(/\/nutrition\?date=2026-01-05$/);
  expect(await read(page, LOGS)).toEqual([entry]);
});

test("missing values must be completed, and zeros are real", async ({ page }) => {
  answer = { status: 200, json: { status: 1, product: { code: CODE, product_name: "מים בטעמים", nutriments: { proteins_100g: 0 } } } };
  await open(page, "ok");
  await type(page, CODE);
  await expect(page.locator("#food-protein")).toHaveValue("0");
  await expect(page.locator("#food-calories")).toHaveValue("");
  await expect(page.getByText("חלק מהערכים חסרים במקור")).toBeVisible();
  await expect(button(page, CONFIRM)).toBeDisabled();
  for (const key of ["calories", "carbs", "fat"]) await page.locator(`#food-${key}`).fill("0");
  // Nor is the measure assumed.
  await expect(page.getByText("יש לבחור לפי התווית")).toBeVisible();
  await expect(button(page, CONFIRM)).toBeDisabled();
  await button(page, "100 גרם").click();
  await button(page, CONFIRM).click();
  await expect(page.getByTestId("food-preview")).toContainText("לפי 100 גרם");
  await button(page, "שמירה ליומן").click();
  expect(await read(page, LOGS)).toMatchObject([{ calories: 0, protein: 0 }]);
  await page.goto("/nutrition/add");
  await expect(page.getByTestId("food-results").getByRole("listitem").first()).toContainText("0 קל׳");
});

test("not found, busy or unreachable leads to manual entry, once", async ({ page }) => {
  answer = { status: 503, json: {} };
  await open(page, "ok");
  await type(page, CODE);
  await expect(page.getByText("יותר מדי חיפושים")).toBeVisible();
  answer = "down";
  await button(page, "ניסיון נוסף").click();
  await expect(page.getByText("החיפוש לא הצליח")).toBeVisible();
  answer = { status: 404, json: { status: 0 } };
  await button(page, "ניסיון נוסף").click();
  await expect(page.getByText("המוצר לא נמצא")).toBeVisible();
  await expect(page.getByTestId("off-credit")).toHaveCount(0);

  await page.getByLabel("שם המאכל").fill("חטיף מקומי");
  for (const [key, n] of [["calories", "900"], ["protein", "20"], ["carbs", "40"], ["fat", "10"]]) {
    await page.locator(`#food-${key}`).fill(n);
  }
  await expect(page.getByText("הקלוריות לא מתאימות")).toBeVisible();
  await page.locator("#food-calories").fill("330");
  await expect(page.getByText("הקלוריות לא מתאימות")).toHaveCount(0);
  await button(page, "100 גרם").click();
  await button(page, "שמירה והמשך לכמות").click();
  await expect(page.getByTestId("food-preview")).toContainText("330");
  expect((await read(page, PRODUCTS))[0].product).toEqual({ barcode: CODE, source: "user" });
  expect(asked).toHaveLength(3);
});

test("lookups stay under the limit, and shop barcodes are never looked up", async ({ page }) => {
  answer = { status: 404, json: { status: 0 } };
  await open(page, "ok");
  await type(page, "2912345678906");
  await expect(page.getByText("ברקוד פנימי של החנות")).toBeVisible();
  expect(asked).toHaveLength(0);
  for (let i = 0; i <= 10; i++) {
    await button(page, "סריקת מוצר אחר").click();
    const digits = `7290000${String(10000 + i)}`;
    const total = [...digits].reduce((n, d, j) => n + Number(d) * (j % 2 ? 3 : 1), 0);
    await type(page, `${digits}${(10 - (total % 10)) % 10}`);
    await expect(page.getByText(i < 10 ? "המוצר לא נמצא" : "יותר מדי חיפושים")).toBeVisible();
  }
  expect(asked).toHaveLength(10);
});

test("backups carry products, and older ones leave them alone", async ({ page }) => {
  await open(page, "ok");
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [PRODUCTS, JSON.stringify([product()])]);
  await page.goto("/backup");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /ייצא גיבוי/ }).click();
  const chunks: Buffer[] = [];
  for await (const chunk of await (await download).createReadStream()) chunks.push(chunk as Buffer);
  const backup = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  expect(backup.data.barcodeProducts).toEqual([product()]);

  const restore = async (data: unknown) => {
    await page.goto("/backup");
    await page.locator("input[type=file]").setInputFiles({
      name: "b.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ ...backup, data })),
    });
    await expect(page.getByText("מוצרים עם ברקוד").last()).toBeVisible();
    await page.getByRole("button", { name: "שחזר עכשיו" }).click();
    await page.getByRole("dialog").getByRole("button").filter({ hasText: /שחזר/ }).click();
    await expect(page.getByRole("button", { name: "רענן עכשיו" })).toBeVisible();
  };
  await page.evaluate((k) => localStorage.removeItem(k), PRODUCTS);
  await restore(backup.data);
  expect(await read(page, PRODUCTS)).toEqual([product()]);
  const older = { ...backup.data };
  delete older.barcodeProducts;
  await restore(older);
  expect(await read(page, PRODUCTS)).toEqual([product()]);
});

test("leaving or hiding the screen turns the camera off", async ({ page }) => {
  await open(page, "ok");
  await start(page);
  await expect(page.getByText("כוון את הברקוד")).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "hidden", { value: false, configurable: true });
  });
  await expect.poll(() => live(page)).toEqual(["ended"]);

  await start(page);
  await expect(page.getByText("כוון את הברקוד")).toBeVisible();
  await page.getByRole("button", { name: "חזרה" }).click();
  await expect(page.getByRole("searchbox")).toBeVisible();
  await expect.poll(() => live(page)).toEqual(["ended", "ended"]);
  await expect(page).toHaveURL(/add\?date=2026-01-05$/);
});

test("a permission granted after leaving doesn't leave the camera on", async ({ page }) => {
  await open(page, "pending");
  await start(page);
  await expect.poll(async () => (await requests(page)).length).toBe(1);
  await page.goBack();
  await expect(page.getByRole("searchbox")).toBeVisible();
  await page.evaluate(() => window.fake.allow!());
  await expect.poll(() => live(page)).toEqual(["ended"]);
});

test("a denied permission is explained", async ({ page }) => {
  await open(page, "denied");
  await start(page);
  await expect(page.getByText("אין הרשאה למצלמה")).toBeVisible();
  await expect(page.getByLabel("או הקלדת המספר")).toBeVisible();
});

test("without support the number can be typed", async ({ page }) => {
  await open(page, "unsupported");
  await start(page);
  await expect(page.getByText("לא תומך בסריקה")).toBeVisible();
  expect(await requests(page)).toHaveLength(0);
  const input = page.getByLabel("או הקלדת המספר");
  await input.fill("7290110324774");
  await input.press("Enter");
  await expect(page.getByText("המספר לא תקין")).toBeVisible();
  await input.fill(CODE);
  await input.press("Enter");
  await expect(page.getByRole("heading", { name: "בדיקה מול התווית" })).toBeVisible();
});

test("fits 360px in both themes", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page, "ok");
  for (const theme of ["light", "dark"]) {
    await page.evaluate((t) => localStorage.setItem("yfos:settings", JSON.stringify({ theme: t })), theme);
    await page.goto("/nutrition/add");
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `qa/screens/barcode-picker-${theme}.png`, animations: "disabled" });
    await page.getByRole("button", { name: "סריקת ברקוד" }).click();
    await start(page);
    await expect(page.getByText("כוון את הברקוד")).toBeVisible();
    await page.screenshot({ path: `qa/screens/barcode-scanning-${theme}.png`, animations: "disabled" });
    await page.evaluate((code) => (window.fake.value = code), CODE);
    await expect(button(page, CONFIRM)).toBeVisible();
    await page.screenshot({ path: `qa/screens/barcode-result-${theme}.png`, animations: "disabled", fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  }
});
