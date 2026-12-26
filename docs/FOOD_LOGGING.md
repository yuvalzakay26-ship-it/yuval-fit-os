# Food logging

One flow: food database → food → quantity → preview → diary. Rules for the whole area are
in [`NUTRITION_SYSTEM_CONTRACT.md`](NUTRITION_SYSTEM_CONTRACT.md).

| File | Role |
| --- | --- |
| `lib/food-portions.ts` | Units, reading quantities, scaling (pure) |
| `lib/foods.ts` | Catalog + personal foods, search, recents, known values (pure) |
| `lib/diary.ts` | Diary day and steps as URLs |
| `components/nutrition/DiaryMeals.tsx` | The day's entries by meal |
| `components/nutrition/AddFoodView.tsx` | Chooses the step from the URL |
| `components/nutrition/FoodPicker.tsx`, `FoodEntryForm.tsx`, `CustomFoodForm.tsx` | The steps |

## Values

Most built-in foods have reference values per 100 g from USDA FoodData Central
([`FOOD_DATABASE.md`](FOOD_DATABASE.md)). For the others nothing is guessed: the user enters
the values once, for 100 g or for one portion. Either way they scale with the quantity.

- Order: the user's saved values (or the personal food), the reference, the latest entry.
- `referenceId` on an entry or a saved value means the values are the reference's own.
  Typing other values, e.g. from a label, removes it; "חזרה לערכי USDA" brings them back.
- Units: גרם, מ״ל, יחידה, פרוסה, כוס, כף, כפית, מנה, אריזה. A built-in food offers those that
  suit it, sized by its source ([`FOOD_DATABASE.md`](FOOD_DATABASE.md)); the size is shown and
  can be changed. Personal foods and products offer all of them, with one measure, גרם or מ״ל
  ([`BARCODE_SCAN.md`](BARCODE_SCAN.md)). Going between units needs the weight of a portion,
  which is asked for once and remembered. Without it the entry can't be saved.
- Saved quantity words that can't be read ("חצי צלחת") count as one serving and are kept
  as written while the quantity is unchanged.
- Calories that were never entered show as "—", not 0.
- Results are rounded to two decimals when stored, and to whole numbers or one decimal on
  screen.

## Diary

- `?date=YYYY-MM-DD` selects a past day on `/nutrition` and `/nutrition/add`; no date, a
  future date or an invalid one means today.
- Editing keeps the entry's id, day and other fields, and never changes the food's saved
  values. Deleting a personal food leaves its diary entries.
- Entries are grouped by meal; one with an unknown meal is listed under נשנוש.
- Quick add logs an earlier entry again and stays on the list. Today it goes to the meal
  of the hour; on a past day it keeps the meal of the earlier entry.
  It, duplicating and deleting can be undone for a few seconds. Undoing a deletion puts the
  same entry back in its place.
- Entries of built-in foods show the food's current photo, not the stored path.
- The protein-goal celebration is for today only.

## Storage

`yfos:custom-foods:v1` holds personal foods, in backups as `customFoods` (older backups
without it leave it alone). `SavedFoodValue` gained an optional `unitGrams`, and with `FoodLog` an optional
`referenceId`. `FoodLog.unitSize` (optional) is the portion size of a built-in food when it was
logged. Older data and backups need no migration.

`/nutrition/library` and `/recipes` redirect. The older `scripts/qa-*` nutrition scripts
target the previous screens; the current checks are in `e2e/food-logging.spec.ts`.
