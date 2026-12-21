import { Suspense } from "react";
import { ExerciseHistoryView } from "@/components/exercises/ExerciseHistoryView";
import { SEED_EXERCISES } from "@/lib/seed-exercises";

export function generateStaticParams() {
  return SEED_EXERCISES.map(({ id }) => ({ id }));
}

export default async function ExerciseHistoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // No 404 for unknown ids: saved workouts may hold exercises that left the library.
  const { id } = await params;
  return (
    <Suspense>
      <ExerciseHistoryView exerciseId={decodeURIComponent(id)} />
    </Suspense>
  );
}
