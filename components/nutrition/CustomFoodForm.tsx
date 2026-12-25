"use client";

import { useState } from "react";
import { removeCustomFood, saveCustomFood } from "@/lib/fitness-store";
import type { CustomFood, ProductInfo } from "@/lib/fitness-types";
import {
  basisFromText,
  FOOD_UNITS,
  formatQuantity,
  isMeasure,
  parseDecimal,
  type Measure,
} from "@/lib/food-portions";
import { looksWrong, parseValueText, toValueText, type ValueText } from "@/lib/food-values";
import { MAX_FOOD_NAME, productId } from "@/lib/foods";
import type { Size } from "@/lib/open-food-facts";
import { cn, createId } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Label } from "@/components/ui/Field";
import { NutritionFields } from "./NutritionFields";
import { OffCredit } from "./OffCredit";
import { QuantityField } from "./QuantityField";

/** A product that isn't saved yet, with what is known about it. */
export interface ProductDraft {
  product: ProductInfo;
  name: string;
  brand: string;
  values: ValueText;
  /** What the values are per 100 of; null when unknown, and then the user must choose. */
  measure: Measure | null;
  serving: Size | null;
  package: Size | null;
}

const MEASURES: Measure[] = ["gram", "ml"];
const SIZES = [
  { key: "serving", label: "במנה אחת", hint: "לא חובה. למשל גביע או כוס" },
  { key: "package", label: "באריזה שלמה", hint: "לא חובה. למשל בקבוק" },
] as const;

/**
 * Create or edit a personal food. For a product with a barcode the values are per 100 g or
 * 100 ml, as on its label, and all of them are required: an unknown value must not be saved
 * as 0.
 */
export function CustomFoodForm({
  food,
  draft,
  initialName = "",
  onSaved,
  onDeleted,
}: {
  food?: CustomFood;
  draft?: ProductDraft;
  initialName?: string;
  onSaved: (id: string) => void;
  /** Needed with `food`. */
  onDeleted?: () => void;
}) {
  const [name, setName] = useState(food?.name ?? draft?.name ?? initialName);
  const [initial] = useState(() =>
    basisFromText(food?.quantity ?? "100 גרם", true),
  );
  const [amount, setAmount] = useState(String(initial.amount));
  const [unit, setUnit] = useState(initial.unit);
  const [values, setValues] = useState(() => draft?.values ?? toValueText(food));
  const savedMeasure = isMeasure(initial.unit) ? initial.unit : null;
  const [measure, setMeasure] = useState(draft ? draft.measure : savedMeasure);
  /** The known sizes in a measure. One in the other measure isn't converted. */
  const sizesIn = (m: Measure | null) => {
    const sizeOf = (key: "serving" | "package") => {
      const known = draft?.[key];
      if (known) return known.measure === m ? String(known.amount) : "";
      return m === savedMeasure ? String(food?.unitGrams?.[key] ?? "") : "";
    };
    return { serving: sizeOf("serving"), package: sizeOf("package") };
  };
  const [sizes, setSizes] = useState(() => sizesIn(measure));
  // As they were on opening, to tell whether the source's data was changed.
  const [before] = useState(() => JSON.stringify([name, values, measure]));
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);

  const quantity = parseDecimal(amount) ?? 0;
  const parsed = parseValueText(values);
  const product = food?.product ?? draft?.product;
  const imported = product?.source === "openfoodfacts";
  const incomplete = product !== undefined && Object.values(values).some((t) => !t.trim());
  const sizeValid = (text: string) => text.trim() === "" || (parseDecimal(text) ?? 0) > 0;
  const canSave =
    name.trim() !== "" &&
    quantity > 0 &&
    parsed !== null &&
    !incomplete &&
    (!product || (measure !== null && Object.values(sizes).every(sizeValid)));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    const id = food?.id ?? (product ? productId(product.barcode) : createId("cfood"));
    const corrected =
      imported && (product.corrected || JSON.stringify([name, values, measure]) !== before);
    // Sizes in the other measure don't carry over.
    const switched = product
      ? measure !== savedMeasure
      : (unit === "ml") !== (initial.unit === "ml");
    const weights = switched ? {} : { ...food?.unitGrams };
    if (product) {
      for (const { key } of SIZES) {
        const size = parseDecimal(sizes[key]);
        if (size) weights[key] = size;
        else delete weights[key];
      }
    }
    const saved = saveCustomFood({
      id,
      name: name.trim(),
      quantity: product && measure ? formatQuantity(100, measure) : formatQuantity(quantity, unit),
      unitGrams: weights,
      ...(product ? { product: { ...product, ...(corrected ? { corrected: true } : {}) } } : {}),
      ...(parsed === "empty" ? { protein: 0, carbs: 0, fat: 0 } : parsed),
    });
    if (saved) onSaved(id);
    else setFailed(true);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <h1 className="text-[20px] font-extrabold text-foreground">
        {food ? "עריכת מאכל" : imported ? "בדיקה מול התווית" : product ? "מוצר חדש" : "מאכל חדש"}
      </h1>
      {product && (
        <p data-testid="barcode" className="text-[12.5px] text-muted">
          {draft?.brand && `${draft.brand} · `}
          ברקוד{" "}
          <span dir="ltr" className="tabular-nums">
            {product.barcode}
          </span>
        </p>
      )}
      <Card className="space-y-4 p-3.5">
        <div>
          <Label htmlFor="custom-food-name">שם המאכל</Label>
          <Input
            id="custom-food-name"
            value={name}
            maxLength={MAX_FOOD_NAME}
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        {product ? (
          <>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12.5px] font-semibold text-foreground">הערכים בתווית הם ל־</p>
                <div role="group" aria-label="הערכים הם עבור" className="flex gap-1">
                  {MEASURES.map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={measure === option}
                      onClick={() => {
                        if (option === measure) return;
                        setMeasure(option);
                        setSizes(sizesIn(option));
                      }}
                      className={cn(
                        "tap h-11 rounded-lg border px-3 text-[12.5px] font-semibold",
                        measure === option
                          ? "border-[color:var(--accent-nutrition)] bg-[color:var(--accent-nutrition-soft)] text-[color:var(--accent-nutrition)]"
                          : "border-border text-muted",
                      )}
                    >
                      {formatQuantity(100, option)}
                    </button>
                  ))}
                </div>
              </div>
              {!measure && (
                <p className="text-[12px] text-muted">
                  יש לבחור לפי התווית. גרם ומ״ל הם לא אותו דבר.
                </p>
              )}
              <NutritionFields value={values} onChange={setValues} />
              {incomplete ? (
                <p className="text-[12px] text-muted">
                  {imported && "חלק מהערכים חסרים במקור. "}
                  יש למלא את כל הערכים מהתווית, גם אם רשום 0.
                </p>
              ) : (
                parsed !== null &&
                parsed !== "empty" &&
                looksWrong(parsed, measure ?? undefined) && (
                  <p role="status" className="text-[12px] font-semibold text-foreground">
                    הקלוריות לא מתאימות לשאר הערכים. כדאי לבדוק שוב בתווית.
                  </p>
                )
              )}
            </div>
            {measure &&
              SIZES.map(({ key, label, hint }) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-3 text-[12.5px]"
                >
                  <span className="text-muted">
                    <span className="block font-semibold text-foreground">
                      {FOOD_UNITS[measure].one} {label}
                    </span>
                    {hint}
                  </span>
                  <input
                    inputMode="decimal"
                    autoComplete="off"
                    maxLength={7}
                    value={sizes[key]}
                    aria-invalid={!sizeValid(sizes[key])}
                    onChange={(e) => setSizes({ ...sizes, [key]: e.target.value })}
                    className="h-11 w-20 shrink-0 rounded-xl border border-border bg-surface-2 text-center text-[16px] font-bold tabular-nums text-foreground outline-none focus:border-[color:var(--accent-nutrition)] aria-invalid:border-red-500"
                  />
                </label>
              ))}
            {imported && <OffCredit barcode={product.barcode} corrected={product.corrected} />}
          </>
        ) : (
          <>
            <QuantityField
              id="custom-food-amount"
              label="הערכים הם עבור"
              amount={amount}
              unit={unit}
              onAmount={setAmount}
              onUnit={(next) => {
                if (isMeasure(next) !== isMeasure(unit)) setAmount(isMeasure(next) ? "100" : "1");
                setUnit(next);
              }}
            />
            <NutritionFields value={values} onChange={setValues} />
          </>
        )}
      </Card>
      {failed && (
        <p role="alert" className="text-[13px] font-semibold text-red-500">
          השמירה במכשיר נכשלה. אפשר לנסות שוב.
        </p>
      )}
      <Button type="submit" size="lg" disabled={!canSave} className="w-full">
        {food ? "שמירת המאכל" : imported ? "הערכים נכונים, המשך לכמות" : "שמירה והמשך לכמות"}
      </Button>
      {food && (
        <Button
          type="button"
          variant="ghost"
          className="w-full text-red-500"
          onClick={() => setDeleting(true)}
        >
          מחיקת המאכל
        </Button>
      )}
      <ConfirmDialog
        open={deleting}
        tone="danger"
        title="למחוק את המאכל?"
        description="רשומות קיימות ביומן יישארו כמו שהן."
        confirmLabel="מחיקה"
        onCancel={() => setDeleting(false)}
        onConfirm={() => {
          if (removeCustomFood(food!.id)) onDeleted?.();
          else setDeleting(false);
        }}
      />
    </form>
  );
}
