import { Suspense } from "react";
import { WorkoutsView } from "@/components/workouts/WorkoutsView";

export default function WorkoutsPage() {
  return (
    <div>
      <Suspense fallback={null}>
        <WorkoutsView />
      </Suspense>
    </div>
  );
}
