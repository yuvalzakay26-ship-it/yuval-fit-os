# Barcode products

`/nutrition/add?scan=` scans; `?scan=<number>` is that product. Local first:

1. A product saved on the device opens the usual quantity step at once, without a request.
2. Otherwise one lookup in Open Food Facts, from the browser.
3. The user checks the values against the label, corrects them, and saves. Not found, no
   connection or too many lookups: the same form, empty.

| File | Role |
| --- | --- |
| `lib/barcode.ts` | Checksum, shop-internal numbers, native reader |
| `lib/open-food-facts.ts` | The lookup, reading a record, limits |
| `BarcodeScanner.tsx` | Camera and typed number |
| `ProductLookup.tsx`, `CustomFoodForm.tsx` | Check or enter a product |
| `OffCredit.tsx` | Attribution |

## Camera

Uses the browser's `BarcodeDetector` (Chrome on Android, needs Google Play Services);
elsewhere the number is typed. The camera opens only on tap and stops on detection, on
leaving and in the background. Images are never stored or sent.

## Values

- Per 100 g or per 100 ml, kept in the product's `quantity` ("100 גרם", "100 מ״ל"). Portion
  sizes (`unitGrams`: serving, package, cup…) are in that same measure.
- Grams and ml never convert into each other. Changing a product's measure clears its sizes,
  and an entry logged in the other measure keeps its own quantity and values.
- Open Food Facts names every value `_100g`, also for drinks, and `nutrition_data_per` doesn't
  tell either. The measure comes from the units of the package and the serving. If they are
  missing or disagree, the user has to choose from the label.
- Products saved before this, all as "100 גרם", stay so until the user changes them.
- All four are required. A value the source lacks, or an impossible one, stays empty; it is
  never saved as 0. A typed 0 is real, so diet drinks count as having values.
- Calories that don't fit the macros show a hint; they can still be saved.
- Numbers a shop assigns (prefix 2, 02, 04) change with each package and aren't looked up.

## Storage

`yfos:barcode-products:v1`, in backups as `barcodeProducts`. Products are `CustomFood`s with
`product: { barcode, source, corrected? }` and the id `barcode-<number>`, so search, favorites,
quantity and diary treat them as personal foods. They are kept apart from the built-in
catalog and from other personal foods. Older backups leave them alone.

## Open Food Facts terms

- **Identification:** `X-User-Agent` with the app's name and address, since browsers can't set
  `User-Agent`. No e-mail is sent. They also ask apps to fill in their usage form, which is
  up to the owner.
- **Limits:** theirs is 15 product reads a minute per user. The app stops at 10, asks once per
  barcode while open, and never searches or retries by itself.
- **Licence:** ODbL, with attribution where the data is shown and in the terms page. Product
  photos (CC BY-SA) aren't used. The data stays on the user's device; publishing a collection
  of it, e.g. adding it to the built-in catalog, would need the same licence.
- **Privacy:** the request holds the barcode only, without cookies or referrer. The page's
  origin and the IP address are visible to them, as in any request.

Tests (`e2e/barcode-scan.spec.ts`) fake the camera, the reader and the server.
