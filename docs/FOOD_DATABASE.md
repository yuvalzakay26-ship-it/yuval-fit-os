# Food database

403 built-in foods to choose from: names, synonyms, categories and photos in
`lib/food-library.ts`. 398 of them have kcal, protein, carbohydrates and fat per 100 g in
`lib/food-nutrition.ts`, and 363 have the weight of at least one portion. It all ships with the
app, so there are no requests and it works offline.

**Source:** U.S. Department of Agriculture, Agricultural Research Service, FoodData Central,
fdc.nal.usda.gov, public domain (CC0 1.0). Files used: SR Legacy (2018-04), Survey/FNDDS
(2024-10-31) and Foundation (2026-10-29).

| File | Role |
| --- | --- |
| `scripts/food-usda-map.json` | Food id → FDC record, state, Hebrew form and portions. **Edit this one** |
| `scripts/build-food-nutrition.mjs` | Reads the downloaded files, checks the portions, writes `lib/food-nutrition.ts` |
| `lib/food-reference.ts` | Read access for the app |

## Rules

- SR Legacy first. FNDDS or Foundation only where SR Legacy has no suitable record.
- The state (raw, cooked, prepared) must fit the food's name and photo, and `form` says in
  Hebrew what was measured: dry or cooked, drained, with skin, fat content. Values are for
  the edible part.
- One food, one clear record. When reasonable records differ a lot, the food stays without
  values and the specific versions are separate foods (tuna in water, tuna in oil).
- No averaging, no recipes calculated here, no copying from similar foods.
- Ids never change. User values always win over these.
- USDA describes US products. Israeli packaged foods can differ, so the user can type the
  label's values instead.


## What is in the catalog

Single ingredients, prepared foods whose reference record defines them, and packaged products.
Not assembled meals, sandwiches, recipes or names that could be several foods. Those are
marked `hidden` in the library: they can't be found or browsed, but entries, favorites, saved
values and links that hold their id keep working. `e2e/food-ids-v2.json` guards the ids.

| Hidden (31) | Foods |
| --- | --- |
| `assembled` | avocado-and-egg-toast, bagel-with-cheese-and-vegetables, beef-meatballs, cereal-with-milk, cheese-and-vegetable-sandwich, chicken-meatballs, chicken-schnitzel, cottage-cheese-with-vegetables, fruit-bowl-with-yogurt, homemade-burger-patty, mixed-nuts-and-seeds, mixed-vegetables, omelet-sandwich, omelet-toast, protein-pancakes, shakshuka, tuna-salad, tuna-sandwich, vegetable-omelet, white-cheese-with-vegetables, whole-wheat-bread-with-peanut-butter, yellow-cheese-toast, yogurt-with-granola-and-fruit |
| `undefined` | beef-steak (cut), crackers (type), seared-tofu (firmness, oil), tuna-plate (oil or water), turkey-breast-slices (roast or deli), white-fish-fillet (species) |
| `duplicate` | avocado-fats (avocado), boiled-eggs-proteins (boiled-eggs) |

Values entered by the user: white-cheese, halloumi-cheese, laffa-bread and ptitim (not in USDA
data), pesto-sauce (records from 372 to 580 kcal).

## Portions

The fourth element of a map entry: `{"unit": [118, "בינונית"], "cup": [150, "פרוסה"]}`, the
grams in one and, when it matters, which one. The build fails unless that weight, for that unit,
is in the food's own USDA record. A few forms compute or leave out the weight:

- `"ml": true`: a liquid. Its density comes from the volume in its record (US cup 236.6 ml, fl
  oz 29.57 ml), so grams and ml convert for this food only.
- `"teaspoon": "volume"`: a third of the record's tablespoon, for smooth foods. For a liquid,
  from its density.
- `true`: the unit suits the food but its size depends on the product (a package). The user is
  asked once. Package sizes of US products are not used.

In the app a size from the source is marked "לפי USDA" and can be changed; only a changed size is
saved, in `SavedFoodValue.unitGrams`. When the user's own values are for a portion ("יחידה"),
the source's size isn't assumed for it. An entry keeps the size it was logged with
(`FoodLog.unitSize`, optional), so a later change doesn't alter it when edited.

35 foods with values have no portion weight in their record, such as sliced cheeses, minced meat
and salmon: grams, or a size from the user.

## Search

`searchFoods` ignores quotes, niqqud, hyphens, final letters and יי/וו, reads the synonyms in
`aliases` and the English name, and accepts a one-letter prefix (ב, ה, ו…). Best match first:
the exact name, an exact synonym, the start of the name, then other words.

Judgement calls: `oats` is dry and has no photo, since the only plain photo (`carbs/oats.webp`)
shows cooked oats and is used for `oatmeal`. Cottage cheese is named by the fat content of its
record (4%, 2%, 1%); there are no records for the Israeli 3%, 5% and 9%. "בטטה צלויה" is baked without oil.

Looked for and not added for lack of a record: לאבנה, בולגרית, בורקס, במבה, ג׳חנון, סילאן, פריקה.
