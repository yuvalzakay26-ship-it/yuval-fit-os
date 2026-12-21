import { Suspense } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { WorkoutsView } from "@/components/workouts/WorkoutsView";

export default function WorkoutsPage() {
  return (
    <div>
      <PageHeader title="אימונים" className="mb-4" />
      <Suspense fallback={null}>
        <WorkoutsView />
      </Suspense>
    </div>
  );
}
