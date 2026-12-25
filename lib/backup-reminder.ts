"use client";

import { updateBackupMeta, useBackupMeta, type BackupMeta } from "./backup";
import { useFoodLogs, useWaterLogs, useWorkouts } from "./fitness-store";
import { useToday } from "./use-today";
import { addDaysISO, toISODate } from "./utils";

/** Days since the last backup, or since the first entry when there is none. */
const REMIND_AFTER = 30;
const FIRST_REMINDER_AFTER = 7;
const SNOOZE_DAYS = 7;

const localDay = (iso: string | undefined) => {
  const date = new Date(iso ?? "");
  return Number.isNaN(date.getTime()) ? null : toISODate(date);
};
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

export type BackupReminder = { lastBackupDays: number | null };

/** Whether to suggest a backup today. `days`: the dates that have entries. */
export function backupReminder(
  meta: BackupMeta,
  days: readonly string[],
  today: string,
): BackupReminder | null {
  if (days.length === 0) return null;
  if (meta.reminderSnoozedUntil && today < meta.reminderSnoozedUntil) return null;
  // A restored file is a backup too, as old as the day it was made.
  const backups = [localDay(meta.lastExportedAt), localDay(meta.lastRestoredBackupCreatedAt)]
    .filter((day) => day !== null)
    .sort();
  const last = backups.at(-1);
  if (last) {
    const lastBackupDays = daysBetween(last, today);
    return lastBackupDays >= REMIND_AFTER ? { lastBackupDays } : null;
  }
  const first = days.reduce((a, b) => (a < b ? a : b));
  return daysBetween(first, today) >= FIRST_REMINDER_AFTER ? { lastBackupDays: null } : null;
}

export function useBackupReminder(): BackupReminder | null {
  const meta = useBackupMeta();
  const workouts = useWorkouts();
  const foods = useFoodLogs();
  const water = useWaterLogs();
  const today = useToday();
  return backupReminder(meta, [...workouts, ...foods, ...water].map((entry) => entry.date), today);
}

export function snoozeBackupReminder(today: string): void {
  updateBackupMeta({ reminderSnoozedUntil: addDaysISO(today, SNOOZE_DAYS) });
}
