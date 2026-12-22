# Food logging

One flow: food database → food → quantity → preview → diary. Rules for the whole area are
in [`NUTRITION_SYSTEM_CONTRACT.md`](NUTRITION_SYSTEM_CONTRACT.md).

| File | Role |
| --- | --- |
| `lib/food-portions.ts` | Units, reading quantities, scaling (pure) |
| `lib/foods.ts` | Catalog + personal foods, search, recents, known values (pure) |
| `lib/diary.ts` | Diary day and steps as URLs |
| `components/nutrition/AddFoodView.tsx` | Chooses the step from the URL |
| `components/nutrition/FoodPicker.tsx`, `FoodEntryForm.tsx`, `CustomFoodForm.tsx` | The steps |

## Values

The catalog has **no nutrition values**, and none are guessed. The user enters a food's
values once, for 100 g or for one portion. Afterwards they scale with the quantity.

- Values come from the saved values or the personal food, else the food's latest entry.
- Units: גרם, מנה, כוס, פרוסה, יחידה. Going between units needs the weight of a portion,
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
- The protein-goal celebration is for today only.

## Storage

`yfos:custom-foods:v1` holds personal foods, in backups as `customFoods` (older backups
without it leave it alone). `SavedFoodValue` gained an optional `unitGrams`. Nothing else
changed.

`/nutrition/library` and `/recipes` redirect. The older `scripts/qa-*` nutrition scripts
target the previous screens; the current checks are in `e2e/food-logging.spec.ts`.
