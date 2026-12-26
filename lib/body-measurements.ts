// Dated body measurements, and the one rule for the current body weight. Pure functions;
// storage is in lib/storage.ts. See docs/BODY_MEASUREMENTS.md.

import type { BodyMeasurement, BodyMetric, BodyValues } from "./fitness-types";
import { isRecord } from "./local-store";
import { rangeStart, type ProgressRange } from "./progress-trends";

export const BODY_METRICS: ReadonlyArray<{
  key: BodyMetric;
  label: string;
  unit: string;
  /** What the form accepts, to catch typing mistakes. Not a judgment. */
  min: number;
  max: number;
}> = [
  { key: "weightKg", label: "משקל", unit: 'ק"ג', min: 20, max: 400 },
  { key: "waistCm", label: "מותניים", unit: 'ס"מ', min: 10, max: 300 },
  { key: "chestCm", label: "חזה", unit: 'ס"מ', min: 10, max: 300 },
  { key: "armsCm", label: "זרועות", unit: 'ס"מ', min: 10, max: 300 },
  { key: "thighsCm", label: "ירכיים", unit: 'ס"מ', min: 10, max: 300 },
];

const isDay = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};
const isAmount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

/** Newest first. Leaves out what can't be used; a missing value stays missing, never 0. */
export function sanitizeBodyMeasurements(value: unknown): BodyMeasurement[] {
  if (!Array.isArray(value)) return [];
  return value
    .flatMap((entry): BodyMeasurement[] => {
      if (!isRecord(entry) || typeof entry.id !== "string" || !isDay(entry.date)) return [];
      const values: BodyValues = {};
      for (const { key } of BODY_METRICS) {
        const amount = entry[key];
        if (isAmount(amount)) values[key] = amount;
      }
      if (Object.keys(values).length === 0) return [];
      const createdAt = typeof entry.createdAt === "string" ? entry.createdAt : "";
      return [{ id: entry.id, date: entry.date, ...values, createdAt }];
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

/** Whether reading the stored list leaves nothing out. */
export function keepsAllMeasurements(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  const known = (list: unknown[]) =>
    list.reduce<number>(
      (n, entry) =>
        n + BODY_METRICS.filter(({ key }) => isRecord(entry) && entry[key] != null).length,
      0,
    );
  const kept = sanitizeBodyMeasurements(value);
  return kept.length === value.length && known(kept) === known(value);
}

export interface BodyPoint {
  date: string;
  value: number;
}

/** The last recorded value of one metric, or null when it was never measured. */
export function latestValue(
  measurements: BodyMeasurement[],
  metric: BodyMetric,
): BodyPoint | null {
  for (const m of measurements) {
    const value = m[metric];
    if (value !== undefined) return { date: m.date, value };
  }
  return null;
}

export interface CurrentWeight {
  kg: number;
  /** Null for the weight in the profile, whose date isn't known. */
  date: string | null;
}

/**
 * The only definition of the current body weight: the latest dated measurement, or, until
 * there is one, the weight in the profile. The protein calculator's weight is an input of
 * that calculator and is never used here.
 */
export function currentBodyWeight(
  measurements: BodyMeasurement[],
  profileWeight: string | undefined,
): CurrentWeight | null {
  const latest = latestValue(measurements, "weightKg");
  if (latest) return { kg: latest.value, date: latest.date };
  const baseline = Number(profileWeight);
  return isAmount(baseline) ? { kg: baseline, date: null } : null;
}

export interface BodyTrend {
  /** Oldest first, one per day. Only days on which this metric was measured. */
  points: BodyPoint[];
  /** Last minus first measurement in the period. Null with fewer than two. */
  change: number | null;
}

export function measurementsInRange(
  measurements: BodyMeasurement[],
  range: ProgressRange,
  now: Date = new Date(),
): BodyMeasurement[] {
  if (range === "all") return measurements;
  const start = rangeStart(range, now);
  return measurements.filter((m) => m.date >= start);
}

export function bodyTrend(
  measurements: BodyMeasurement[],
  metric: BodyMetric,
  range: ProgressRange,
  now: Date = new Date(),
): BodyTrend {
  const byDay = new Map<string, number>();
  for (const m of measurementsInRange(measurements, range, now)) {
    const value = m[metric];
    if (value !== undefined && !byDay.has(m.date)) byDay.set(m.date, value);
  }
  const points = [...byDay].map(([date, value]) => ({ date, value })).reverse();
  return {
    points,
    change:
      points.length < 2 ? null : +(points[points.length - 1].value - points[0].value).toFixed(2),
  };
}

/** A typed value: null when empty, NaN when it isn't a number. Accepts a decimal comma. */
export function parseMeasure(text: string): number | null {
  const trimmed = text.trim().replace(",", ".");
  if (trimmed === "") return null;
  return /^\d+(\.\d*)?$|^\.\d+$/.test(trimmed) ? +Number(trimmed).toFixed(2) : NaN;
}
