import { test, expect, type Page } from "@playwright/test";
import { parseBarcode } from "../lib/barcode";
import { seedWelcomeSeen } from "./fixtures";

// Barcode proof of concept (docs/BARCODE_SCAN.md), with a fake camera and reader.
const CODE = "7290110324773";

test("only valid product barcodes are accepted", () => {
  for (const code of [CODE, "3017620422003", "96385074", "036000291452"]) {
    expect(parseBarcode(code)).toBe(code);
  }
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
  await page.goto("/nutrition/add?date=2026-01-05");
  await page.getByRole("button", { name: "סריקת ברקוד" }).click();
  await expect(page.getByRole("heading", { name: "סריקת ברקוד" })).toBeVisible();
}
const start = (page: Page) => page.getByRole("button", { name: "הפעלת מצלמה" }).click();
const live = (page: Page) =>
  page.evaluate(() => window.fake.tracks.map((t) => t.readyState));
const requests = (page: Page) => page.evaluate(() => window.fake.requests);

test("scans, shows the number and turns the camera off", async ({ page }) => {
  await open(page, "ok");
  const stored = await page.evaluate(() => JSON.stringify(localStorage));
  expect(await requests(page)).toHaveLength(0);
  const sent: string[] = [];
  // Prefetching of the app's own pages is fine; uploads and other sites are not.
  const origin = new URL(page.url()).origin;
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
  await expect(page.getByTestId("barcode-result")).toHaveCount(0);

  await page.evaluate((code) => (window.fake.value = code), CODE);
  await expect(page.getByTestId("barcode-result")).toContainText(CODE);
  expect(await live(page)).toEqual(["ended"]);
  await expect(page.locator("video")).toBeHidden();

  await page.getByRole("button", { name: "סריקה נוספת" }).click();
  await expect(page.getByTestId("barcode-result")).toContainText(CODE);
  expect(await live(page)).toEqual(["ended", "ended"]);
  expect(sent).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(stored);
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
  await expect(page.getByTestId("barcode-result")).toContainText(CODE);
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
    await expect(page.getByTestId("barcode-result")).toBeVisible();
    await page.screenshot({ path: `qa/screens/barcode-result-${theme}.png`, animations: "disabled" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  }
});
