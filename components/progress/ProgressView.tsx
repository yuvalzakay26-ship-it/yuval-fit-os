"use client";

import Link from "next/link";
import {
  useFoodLogs,
  useSupplements,
  useWaterLogs,
  useWorkouts,
} from "@/lib/fitness-store";
import { useGymVisits } from "@/lib/gym-attendance";
import { EmptyState, SectionHeader } from "@/components/ui/PageHeader";
import { ChartIcon } from "@/components/ui/icons";
import { LastWorkoutSummary } from "@/components/workouts/LastWorkoutSummary";
import { HabitsCard } from "./HabitsCard";
import { MuscleGroupCard } from "./MuscleGroupCard";
import { RecordsCard } from "./RecordsCard";
import { TrendCard } from "./TrendCard";

/** Read-only: everything here is derived from saved data. See docs/PROGRESS.md. */
export function ProgressView() {
  const workouts = useWorkouts();
  const foodLogs = useFoodLogs();
  const waterLogs = useWaterLogs();
  const supplements = useSupplements();
  const gymVisits = useGymVisits();

  if (
    [workouts, foodLogs, waterLogs, supplements, gymVisits].every((list) => list.length === 0)
  ) {
    return (
      <EmptyState
        accent="var(--accent-energy)"
        accentSoft="var(--accent-energy-soft)"
        icon={<ChartIcon className="h-7 w-7" />}
        title="אין עדיין נתונים להצגה"
        description="תעד אימונים וארוחות וההתקדמות שלך תופיע כאן — שבוע אחרי שבוע."
      />
    );
  }

  return (
    <div className="space-y-6">
      <TrendCard workouts={workouts} />

      <section>
        <SectionHeader title="סטים לפי קבוצת שריר" accent="var(--accent-strength)" />
        <MuscleGroupCard workouts={workouts} />
      </section>

      <section>
        <SectionHeader
          title="שיאים אישיים"
          accent="var(--accent-energy)"
          action={
            <Link
              href="/exercises"
              className="tap -my-3 flex h-11 shrink-0 items-center text-[13px] font-semibold text-accent"
            >
              כל התרגילים
            </Link>
          }
        />
        <RecordsCard workouts={workouts} />
      </section>

      <section>
        <SectionHeader title="האימון האחרון שלך" accent="var(--accent-strength)" />
        <LastWorkoutSummary session={workouts[0] ?? null} />
      </section>

      <section>
        <SectionHeader title="הרגלים ומדדים" accent="var(--accent-water)" />
        <HabitsCard />
      </section>
    </div>
  );
}
