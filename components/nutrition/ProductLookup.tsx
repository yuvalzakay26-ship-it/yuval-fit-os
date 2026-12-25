"use client";

import { useEffect, useState } from "react";
import { isStoreBarcode } from "@/lib/barcode";
import { toValueText } from "@/lib/food-values";
import { lookUpBarcode, type LookupResult } from "@/lib/open-food-facts";
import { Button } from "@/components/ui/Button";
import { CustomFoodForm } from "./CustomFoodForm";

const PROBLEM: Record<Exclude<LookupResult["status"], "found">, string> = {
  missing: "המוצר לא נמצא ב־Open Food Facts. אפשר להזין אותו פעם אחת מהתווית.",
  offline: "אין חיבור לאינטרנט. אפשר לנסות שוב, או להזין את המוצר מהתווית.",
  busy: "יש כרגע יותר מדי חיפושים. אפשר לנסות שוב בעוד דקה, או להזין מהתווית.",
  failed: "החיפוש לא הצליח. אפשר לנסות שוב, או להזין את המוצר מהתווית.",
};

/** A barcode that isn't saved here yet: look it up, check it against the label, save. */
export function ProductLookup({
  barcode,
  onSaved,
  onRescan,
  onManual,
}: {
  barcode: string;
  onSaved: (id: string) => void;
  onRescan: () => void;
  /** Add an ordinary personal food instead. */
  onManual: () => void;
}) {
  const [result, setResult] = useState<LookupResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const store = isStoreBarcode(barcode);

  useEffect(() => {
    if (store) return;
    let left = false;
    void lookUpBarcode(barcode).then((answer) => {
      if (!left) setResult(answer);
    });
    return () => {
      left = true;
    };
  }, [barcode, attempt, store]);

  const note = "rounded-xl bg-surface-2 px-4 py-3 text-[13px] leading-relaxed text-foreground";
  const rescan = (
    <Button variant="ghost" className="w-full" onClick={onRescan}>
      סריקת מוצר אחר
    </Button>
  );

  if (store) {
    return (
      <div className="space-y-3">
        <p className={note}>
          זה ברקוד פנימי של החנות, למשל של מוצר במשקל. הוא משתנה מאריזה לאריזה, ולכן אי אפשר
          לזהות לפיו מוצר.
        </p>
        <Button className="w-full" onClick={onManual}>
          הוספה כמאכל חדש
        </Button>
        {rescan}
      </div>
    );
  }
  if (!result) {
    return (
      <p role="status" className="py-16 text-center text-[14px] text-muted">
        מחפש את המוצר…
      </p>
    );
  }

  const product = result.status === "found" ? result.product : null;
  return (
    <div className="space-y-3">
      {result.status !== "found" && (
        <div role="status" className={note}>
          {PROBLEM[result.status]}
          {result.status !== "missing" && (
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setAttempt(attempt + 1);
              }}
              className="tap block min-h-11 font-semibold text-[color:var(--accent-nutrition)]"
            >
              ניסיון נוסף
            </button>
          )}
        </div>
      )}
      <CustomFoodForm
        draft={{
          product: { barcode, source: product ? "openfoodfacts" : "user" },
          name: product?.name ?? "",
          brand: product?.brand ?? "",
          values: product?.values ?? toValueText(),
          measure: product?.measure ?? null,
          serving: product?.serving ?? null,
          package: product?.package ?? null,
        }}
        onSaved={onSaved}
      />
      {rescan}
    </div>
  );
}
