"use client";

import { useState } from "react";
import { removeCustomFood, saveCustomFood } from "@/lib/fitness-store";
import type { CustomFood } from "@/lib/fitness-types";
import { basisFromText, formatQuantity, parseDecimal } from "@/lib/food-portions";
import { MAX_FOOD_NAME } from "@/lib/foods";
import { createId } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Label } from "@/components/ui/Field";
import { NutritionFields, parseValueText, toValueText } from "./NutritionFields";
import { QuantityField } from "./QuantityField";

/** Create or edit a personal food. */
export function CustomFoodForm({
  food,
  initialName = "",
  onSaved,
  onDeleted,
}: {
  food?: CustomFood;
  initialName?: string;
  onSaved: (id: string) => void;
  onDeleted: () => void;
}) {
  const [name, setName] = useState(food?.name ?? initialName);
  const [initial] = useState(() => basisFromText(food?.quantity ?? "100 גרם"));
  const [amount, setAmount] = useState(String(initial.amount));
  const [unit, setUnit] = useState(initial.unit);
  const [values, setValues] = useState(() => toValueText(food));
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);

  const quantity = parseDecimal(amount) ?? 0;
  const parsed = parseValueText(values);
  const canSave = name.trim() !== "" && quantity > 0 && parsed !== null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    const id = food?.id ?? createId("cfood");
    const saved = saveCustomFood({
      id,
      name: name.trim(),
      quantity: formatQuantity(quantity, unit),
      unitGrams: food?.unitGrams,
      ...(parsed === "empty" ? { protein: 0, carbs: 0, fat: 0 } : parsed),
    });
    if (saved) onSaved(id);
    else setFailed(true);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <h1 className="text-[20px] font-extrabold text-foreground">
        {food ? "עריכת מאכל" : "מאכל חדש"}
      </h1>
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
        <QuantityField
          id="custom-food-amount"
          label="הערכים הם עבור"
          amount={amount}
          unit={unit}
          onAmount={setAmount}
          onUnit={(next) => {
            if ((next === "gram") !== (unit === "gram")) setAmount(next === "gram" ? "100" : "1");
            setUnit(next);
          }}
        />
        <NutritionFields value={values} onChange={setValues} />
      </Card>
      {failed && (
        <p role="alert" className="text-[13px] font-semibold text-red-500">
          השמירה במכשיר נכשלה. אפשר לנסות שוב.
        </p>
      )}
      <Button type="submit" size="lg" disabled={!canSave} className="w-full">
        {food ? "שמירת המאכל" : "שמירה והמשך לכמות"}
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
          removeCustomFood(food!.id);
          onDeleted();
        }}
      />
    </form>
  );
}
