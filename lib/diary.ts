// The diary day and the add-food steps live in the URL, so Back and reload keep them.

import { todayISO, toISODate } from "./utils";

/** A valid past day from the URL, or today. */
export function diaryDate(param: string | null): string {
  const today = todayISO();
  if (!param || !/^\d{4}-\d{2}-\d{2}$/.test(param) || param > today) return today;
  const [year, month, day] = param.split("-").map(Number);
  return toISODate(new Date(year, month - 1, day)) === param ? param : today;
}

function href(path: string, date: string, params: Record<string, string> = {}): string {
  const query = new URLSearchParams(params);
  if (date !== todayISO()) query.set("date", date);
  return query.size > 0 ? `${path}?${query}` : path;
}

export const diaryHref = (date: string) => href("/nutrition", date);

export type AddFoodStep =
  | { foodId: string }
  /** Log the same as an earlier entry that has no food in the database. */
  | { log: string }
  | { edit: string }
  /** A new personal food, optionally with its name. */
  | { create: string }
  | { editFood: string }
  /** The barcode scanner, or with a number, that product. */
  | { scan: string };

export const addFoodHref = (date: string, step?: AddFoodStep) =>
  href("/nutrition/add", date, step);
