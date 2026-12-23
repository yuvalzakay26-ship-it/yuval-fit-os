# Food database

250 built-in foods: names, categories and photos in `lib/food-library.ts`. 216 of them have
kcal, protein, carbohydrates and fat per 100 g in `lib/food-nutrition.ts`. It all ships with
the app (about 25 KB), so there are no requests and it works offline.

**Source:** U.S. Department of Agriculture, Agricultural Research Service, FoodData Central,
fdc.nal.usda.gov, public domain (CC0 1.0). Files used: SR Legacy (2018-04), Survey/FNDDS
(2024-10-31) and Foundation (2026-10-29).

| File | Role |
| --- | --- |
| `scripts/food-usda-map.json` | Food id → FDC record, state and Hebrew form. **Edit this one** |
| `scripts/build-food-nutrition.mjs` | Reads the downloaded files, writes `lib/food-nutrition.ts` |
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

Judgement calls: `oats` is dry and has no photo, since the only plain photo (`carbs/oats.webp`)
shows cooked oats and is used for `oatmeal`. Cottage cheese is named by the fat content of its
record (4%, 2%, 1%); there are no records for the Israeli 3%, 5% and 9%. "בטטה צלויה" is baked without oil.

## Without values (34)

| Why | Foods |
| --- | --- |
| Mixed dish, depends on the recipe | avocado-and-egg-toast, bagel-with-cheese-and-vegetables, cereal-with-milk, cheese-and-vegetable-sandwich, cottage-cheese-with-vegetables, fruit-bowl-with-yogurt, omelet-sandwich, omelet-toast, protein-pancakes, tuna-sandwich, vegetable-omelet, white-cheese-with-vegetables, whole-wheat-bread-with-peanut-butter, yellow-cheese-toast, yogurt-with-granola-and-fruit, beef-meatballs, chicken-meatballs, tuna-salad, mixed-vegetables, mixed-nuts-and-seeds |
| Not in USDA data | shakshuka, white-cheese, halloumi-cheese, laffa-bread, ptitim |
| Several records that differ too much | beef-steak (cut), homemade-burger-patty (fat), tuna-plate (oil or water), turkey-breast-slices (roast or deli), white-fish-fillet (species), chicken-schnitzel (coating, frying), seared-tofu (firmness, oil), crackers (type), pesto-sauce (372–580 kcal) |

Looked for and not added for lack of a record: לאבנה, חלווה, בולגרית, בורקס, במבה, ג׳חנון.
