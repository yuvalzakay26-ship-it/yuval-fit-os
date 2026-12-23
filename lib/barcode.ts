// Barcode numbers and the browser's native reader. See docs/BARCODE_SCAN.md.

/** Retail product codes: EAN-13, EAN-8 and UPC-A. */
const FORMATS = ["ean_13", "ean_8", "upc_a"];

/**
 * The digits of a valid product barcode, or null. The last digit is a checksum. UPC-A gets
 * its leading zero, so one product has one number however it was read.
 */
export function parseBarcode(text: string): string | null {
  const digits = text.replace(/[\s-]/g, "");
  if (!/^(\d{8}|\d{12,13})$/.test(digits)) return null;
  // Weights 3 and 1 alternate, starting with 1 at the check digit.
  const sum = [...digits].reverse().reduce((n, d, i) => n + Number(d) * (i % 2 ? 3 : 1), 0);
  if (sum % 10 !== 0) return null;
  return digits.length === 12 ? `0${digits}` : digits;
}

/** Numbers a shop gives itself, often holding the weight or price of one package. */
export const isStoreBarcode = (barcode: string) =>
  barcode.length === 8 ? /^[02]/.test(barcode) : /^(2|02|04)/.test(barcode);

// Not in TypeScript's DOM types yet.
interface Detector {
  detect(source: HTMLVideoElement): Promise<Array<{ rawValue: string }>>;
}
interface DetectorClass {
  new (options: { formats: string[] }): Detector;
  getSupportedFormats(): Promise<string[]>;
}

/** The native reader, or null without one. Its presence alone doesn't mean it can read. */
export async function createDetector(): Promise<Detector | null> {
  const Native = (window as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (!Native || !navigator.mediaDevices?.getUserMedia) return null;
  try {
    const supported = await Native.getSupportedFormats();
    const formats = FORMATS.filter((format) => supported.includes(format));
    return formats.includes("ean_13") ? new Native({ formats }) : null;
  } catch {
    return null;
  }
}
