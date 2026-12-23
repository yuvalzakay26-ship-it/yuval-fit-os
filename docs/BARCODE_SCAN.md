# Barcode scan (proof of concept)

Temporary screen, `/nutrition/add?scan=`, opened from the food database. It answers one
question: does scanning work in the installed Chrome PWA? It shows the number and nothing
else: no product lookup, no saving, no change to the food database.

- `lib/barcode.ts`: checksum validation (EAN-13, EAN-8, UPC-A) and feature detection.
- `components/nutrition/BarcodeScanner.tsx`: camera and manual entry.
- Uses the browser's `BarcodeDetector`; no library. Chrome on Android has it and needs Google
  Play Services. Elsewhere the screen says so, without asking for the camera, and the number
  can be typed.
- The camera is requested only by the start button. It stops on detection, on "עצירה", on
  leaving the screen, and when the app goes to the background. A permission granted after
  leaving closes the camera at once.
- Frames are read on the device and are never stored or sent.

Tests use a fake camera and reader (`e2e/barcode-scan.spec.ts`). Reading real barcodes can
only be checked on a phone.

To remove: delete those files, the `scan` step in `lib/diary.ts` and `AddFoodView`, the button
in `FoodPicker`, `BarcodeIcon`, and the paragraph in `app/privacy/page.tsx`.
