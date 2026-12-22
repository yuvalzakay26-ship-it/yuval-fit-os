import { Suspense } from "react";
import { AddFoodView } from "@/components/nutrition/AddFoodView";

export default function NutritionAddPage() {
  return (
    <Suspense>
      <AddFoodView />
    </Suspense>
  );
}
