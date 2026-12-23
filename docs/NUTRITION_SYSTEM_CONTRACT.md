# Nutrition System Contract

> The single source of truth for **what the nutrition area is** and **what it is
> allowed to do**. Read this before touching anything under `/nutrition`,
> `components/nutrition/`, `lib/food-library.ts`, or the
> photo/AI route. The add-food flow itself is in [`FOOD_LOGGING.md`](FOOD_LOGGING.md). It complements (does not replace)
> [`NUTRITION_CLARITY_PASS.md`](NUTRITION_CLARITY_PASS.md) and
> [`NUTRITION_PHOTO_ASSIST.md`](NUTRITION_PHOTO_ASSIST.md).

## Product principle

**The app helps the user log what they ate — it never tells them what to eat.**

The nutrition area is a *journal*, not a coach. Everything is framed around
accurate, honest, device-local logging. There is no "recommended", "healthy for
you", "correct nutrition", diet, or meal-plan language anywhere in the nutrition
UI, and there must never be.

## The three concepts (and only three)

The nutrition area is organised around exactly three first-class concepts. Any
new feature must map onto one of them or it does not belong here.

### 1. Nutrition Log — what the user actually ate

- **Type:** `FoodLog` (`lib/fitness-types.ts`), stored in `localStorage` via the
  `foodLogs` module of `lib/fitness-store.ts`. **This schema is frozen.**
- The journal section is the source of truth for the day selected at the top.
  The day's summary (`MacroSummary`) is a read-only roll-up of it.
- Written only through `addFoodLog`. Every add path ends here.

### 2. Food Database — the one way to add food

- The built-in catalog (`lib/food-library.ts`) plus the user's own foods
  (`CustomFood`). Every "הוסף אוכל" opens it at `/nutrition/add`.
- **Values are either USDA reference values or the user's own**, and the app says which.
  Reference values come only from a mapped source record ([`FOOD_DATABASE.md`](FOOD_DATABASE.md));
  foods without a clear match have none, and the user enters them once. The user's values
  always win. Products added by barcode come from Open Food Facts or the label, are confirmed
  by the user, and are stored apart ([`BARCODE_SCAN.md`](BARCODE_SCAN.md)). Values are never inferred from a name or a picture.

### 3. Nutrition Value Extractor — extraction only, user confirms before save

- A tool that reads **values** from an image (a label/plate) or, in future,
  pasted text, and proposes them for the user to **review and edit before
  saving**. Titled **"חלץ ערכים מתמונה או טקסט"**.
- **Today:** the photo flow exists as a real but **dormant** server route
  (`/api/nutrition/analyze-photo`, gated by `isNutritionAiConfigured()`). With no
  key configured (the production default) the UI doesn't mention it. With a key/mock
  `PhotoScanCard` appears: capture → review → confirm.
- It is **extraction, not advice** (see below).

### The recipe library is retired (2026-12-22)

It is no longer shown, and `/recipes` leads to the diary. `lib/recipes.ts` and
`public/recipes` stay: entries logged from recipes are ordinary `FoodLog`s and must
keep working.

## Screen hierarchy (`components/nutrition/NutritionView.tsx`)

1. The diary day, its summary (`MacroSummary`, shared with Today) and **הוסף אוכל**.
2. The day's entries by meal (`DiaryMeals`): tap to edit; the menu duplicates and deletes.
3. The value extractor, only when AI is configured.

Water and supplements are on Today and their own screens. The protein calculator is in
Settings. The accent is orange, the same as Today (`--accent-nutrition`).

## What AI is and is NOT allowed to do

AI in the nutrition area is **only** for value **extraction**. It:

- ✅ reads values from an image/text and proposes a **draft for review**;
- ✅ saves **only** after explicit user confirmation (no auto-save, ever);
- ✅ runs server-side only; the image is used for the request and **never stored**.

It must **never**:

- ❌ recommend foods or what to eat;
- ❌ create diets, meal plans, or programs;
- ❌ generate recipes;
- ❌ make medical / body / weight / "healthy for you" claims;
- ❌ save anything without the user confirming first.

All AI-facing copy is framed as estimate/extraction ("הערכת ערכים בלבד · אפשר
לערוך לפני שמירה"), never as advice.

## What data is stored, and where

- **Everything is local-first** — `localStorage` on the user's device. The
  reassurance line on the screen ("הנתונים נשמרים במכשיר שלך.") is literally true.
- `FoodLog` entries, personal foods, saved values, favorites, water, supplements,
  protein goal — all local.
- The food catalog is a **static seed shipped with the app** (nothing to back up).
- The extractor sends an image to the server **only** for the duration of the
  analyze request and stores **nothing** server-side.

## What is frozen by this contract

- The `FoodLog` schema and existing nutrition storage keys (additions only).
- The photo/AI route, provider configuration, gating, and no-auto-save policy.

## Future steps

- Extend the extractor to **pasted text / nutrition labels** (still review-first).
- Keep every addition mapped to one of the three concepts above.
