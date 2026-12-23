import { PageHeader } from "@/components/ui/PageHeader";
import { NutritionView } from "@/components/nutrition/NutritionView";
import { isNutritionAiConfigured } from "@/lib/nutrition-ai";

// The photo card is shown only when AI is configured on the server. Only this boolean
// reaches the client, never the key. See docs/NUTRITION_PHOTO_ASSIST.md.
//
// Rendered per request, so a key added after the build still gates correctly.
export const dynamic = "force-dynamic";

export default function NutritionPage() {
  return (
    <div>
      <PageHeader title="תזונה" className="mb-3" />
      <NutritionView aiEnabled={isNutritionAiConfigured()} />
    </div>
  );
}
