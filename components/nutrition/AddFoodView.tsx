"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useIsClient } from "@/lib/active-workout-draft";
import { parseBarcode } from "@/lib/barcode";
import { addFoodHref, diaryDate, diaryHref, type AddFoodStep } from "@/lib/diary";
import { useCustomFoods, useFoodLogs, useSavedFoodValues } from "@/lib/fitness-store";
import { findFood, productId, recentFoods, valuesOfFood, valuesOfLog, type FoodFilter } from "@/lib/foods";
import { formatHebrewDate, todayISO } from "@/lib/utils";
import { ChevronIcon } from "@/components/ui/icons";
import { BarcodeScanner } from "./BarcodeScanner";
import { CustomFoodForm } from "./CustomFoodForm";
import { FoodEntryForm } from "./FoodEntryForm";
import { FoodPicker } from "./FoodPicker";
import { ProductLookup } from "./ProductLookup";

/** Marks history entries made here, so the in-page back button can use them. */
const STEP = "yfosFoodStep";

/** Food database → quantity → diary. Steps are in the URL; see docs/FOOD_LOGGING.md. */
export function AddFoodView() {
  const router = useRouter();
  const params = useSearchParams();
  const isClient = useIsClient();
  const logs = useFoodLogs();
  const customFoods = useCustomFoods();
  const saved = useSavedFoodValues();
  // Kept here, so going back from a food returns to the same results.
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FoodFilter>(
    params.get("view") === "favorites" ? "favorites" : "all",
  );

  // Dates and stored foods are only known in the browser.
  if (!isClient) return null;

  const date = diaryDate(params.get("date"));
  const go = (step: AddFoodStep) => {
    window.history.pushState({ [STEP]: true }, "", addFoodHref(date, step));
    window.scrollTo(0, 0);
  };
  // Not the whole current state: the router ignores URL changes that carry its own.
  const replace = (step?: AddFoodStep) =>
    window.history.replaceState(
      { [STEP]: window.history.state?.[STEP] },
      "",
      addFoodHref(date, step),
    );
  const toDiary = () => router.replace(diaryHref(date));

  const editId = params.get("edit");
  const create = params.get("create");
  const editFood = customFoods.find((f) => f.id === params.get("editFood"));
  const edited = editId ? logs.find((l) => l.id === editId) : undefined;
  // A saved product opens like any other food, without a lookup.
  const scan = params.get("scan");
  const barcode = scan ? parseBarcode(scan) : null;
  const scanned = barcode ? findFood(productId(barcode), customFoods) : undefined;
  const food = scanned ?? findFood(params.get("foodId") ?? edited?.sourceFoodId, customFoods);
  const source = logs.find((l) => l.id === params.get("log"));

  const foodValues = food ? valuesOfFood(food, saved, customFoods, logs) : null;
  const ownValues = edited ? valuesOfLog(edited) : null;

  const scanning = scan !== null && !scanned;
  const picking = !scanning && !edited && create === null && !editFood && !food && !source;
  const back = () => {
    if (picking || (edited && !scanning)) toDiary();
    else if (window.history.state?.[STEP]) window.history.back();
    else replace();
  };

  return (
    <div>
      <div className="mb-3 flex items-center gap-1">
        <button
          type="button"
          aria-label="חזרה"
          onClick={back}
          className="tap -ms-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-foreground"
        >
          <ChevronIcon className="h-5 w-5" />
        </button>
        {picking ? (
          <h1 className="text-[22px] font-extrabold text-foreground">הוסף אוכל</h1>
        ) : (
          <p className="text-[14px] font-semibold text-muted">
            {edited ? "עריכת רשומה" : "הוסף אוכל"}
          </p>
        )}
        {date !== todayISO() && (
          <p data-testid="diary-date" className="ms-auto text-[12.5px] font-semibold text-muted">
            {formatHebrewDate(date)}
          </p>
        )}
      </div>

      {picking ? (
        <FoodPicker
          date={date}
          query={query}
          filter={filter}
          onQuery={setQuery}
          onFilter={setFilter}
          onStep={go}
        />
      ) : scanning ? (
        barcode ? (
          <ProductLookup
            key={barcode}
            barcode={barcode}
            onSaved={(id) => replace({ foodId: id })}
            onRescan={() => replace({ scan: "" })}
            onManual={() => replace({ create: "" })}
          />
        ) : (
          <BarcodeScanner onBarcode={(code) => replace({ scan: code })} />
        )
      ) : edited ? (
        <FoodEntryForm
          key={edited.id}
          editing
          date={date}
          food={food}
          log={edited}
          // Its own values, with the weights known for the food.
          known={ownValues && { ...ownValues, unitGrams: foodValues?.unitGrams ?? {} }}
          onSaved={toDiary}
        />
      ) : editFood || create !== null ? (
        <CustomFoodForm
          key={editFood?.id ?? "new"}
          food={editFood}
          initialName={create ?? ""}
          // Replaced, so Back doesn't return to a finished form.
          onSaved={(id) => (editFood ? back() : replace({ foodId: id }))}
          onDeleted={() => replace()}
        />
      ) : (
        <FoodEntryForm
          key={food?.id ?? source?.id}
          date={date}
          food={food}
          log={source ?? recentFoods(logs.filter((l) => l.sourceFoodId === food?.id), 1)[0]}
          known={food ? foodValues : source ? valuesOfLog(source) : null}
          onEditFood={food?.custom ? () => go({ editFood: food.id }) : undefined}
          onSaved={toDiary}
        />
      )}
    </div>
  );
}
