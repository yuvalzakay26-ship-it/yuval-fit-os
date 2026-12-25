import { Suspense } from "react";
import { SupplementForm } from "@/components/supplements/SupplementForm";

export default function NutritionSupplementAddPage() {
  return (
    <Suspense>
      <SupplementForm />
    </Suspense>
  );
}
