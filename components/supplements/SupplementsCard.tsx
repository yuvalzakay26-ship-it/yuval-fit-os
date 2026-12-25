"use client";

import {
  activeSupplements,
  supplementDaySummary,
  takenSupplementIds,
} from "@/lib/analytics";
import {
  toggleSupplementTaken,
  useSupplementLogs,
  useSupplements,
} from "@/lib/fitness-store";
import type { Supplement } from "@/lib/fitness-types";
import { useToday } from "@/lib/use-today";
import { todayISO } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/Card";
import { PillIcon } from "@/components/ui/icons";
import { SupplementCheck } from "./SupplementCheck";
import { SUPPLEMENT_CATEGORY_LABELS, SUPPLEMENT_TIMING_LABELS } from "./supplement-copy";

/** A short "morning · evening" timing line, falling back to the category label. */
function metaLine(s: Supplement): string {
  const times = s.schedule?.timesOfDay ?? [];
  if (times.length > 0) {
    return times.map((t) => SUPPLEMENT_TIMING_LABELS[t]).join(" · ");
  }
  return SUPPLEMENT_CATEGORY_LABELS[s.category];
}

/** Today's checklist of every active supplement. Renders nothing until one is configured. */
export function SupplementsCard() {
  const supplements = useSupplements();
  const logs = useSupplementLogs();
  const today = useToday();

  const active = activeSupplements(supplements);
  const taken = takenSupplementIds(logs, today);
  const summary = supplementDaySummary(supplements, logs, today);

  if (active.length === 0) return null;
  return (
    <Card className="pb-2">
      <CardHeader
        icon={<PillIcon className="h-[18px] w-[18px]" />}
        title="תוספים"
        accent="var(--accent-supplement)"
        href="/nutrition/supplements"
        linkLabel="פתח מעקב תוספים"
      >
        <span className="text-[12.5px] font-medium text-muted">
          {summary.taken} מתוך {summary.active} סומנו
        </span>
      </CardHeader>
      <ul className="mt-2 divide-y divide-border">
        {active.map((s) => (
          <li key={s.id} className="flex items-center gap-3 py-1.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold text-foreground">
                {s.name}
              </p>
              <p className="truncate text-[12px] text-muted">{metaLine(s)}</p>
            </div>
            <SupplementCheck
              taken={taken.has(s.id)}
              name={s.name}
              onToggle={() => toggleSupplementTaken(s.id, todayISO())}
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}
