"use client";

import { useState } from "react";
import Link from "next/link";
import type { BodyMeasurement, BodyMetric } from "@/lib/fitness-types";
import {
  BODY_METRICS,
  bodyTrend,
  latestValue,
  measurementsInRange,
} from "@/lib/body-measurements";
import { useIsClient } from "@/lib/active-workout-draft";
import {
  removeBodyMeasurement,
  useBodyMeasurements,
  useCurrentBodyWeight,
} from "@/lib/fitness-store";
import type { ProgressRange } from "@/lib/progress-trends";
import { useToday } from "@/lib/use-today";
import { cn, formatHebrewDate } from "@/lib/utils";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DateChart } from "@/components/ui/DateChart";
import { EmptyState, PageHeader, SectionHeader } from "@/components/ui/PageHeader";
import {
  ChevronIcon,
  FigureIcon,
  MoreIcon,
  PencilIcon,
  PlusIcon,
} from "@/components/ui/icons";
import { dayMonth, RangeFilter } from "@/components/progress/period";
import { MeasurementForm } from "./MeasurementForm";

const ACCENT = "var(--accent-learn)";
/** Circumferences are often measured monthly, so a missed month still connects. */
const GAP_DAYS = 70;
const PAGE = 20;

const fullDate = (iso: string) => `${formatHebrewDate(iso)} ${iso.slice(0, 4)}`;
/** The sign stays left of the number inside Hebrew text. */
const signed = (n: number) => `\u2066${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}\u2069`;

/** Body weight and circumferences over time. See docs/BODY_MEASUREMENTS.md. */
export function MeasurementsView() {
  // Read the current date below.
  useToday();
  const isClient = useIsClient();
  const measurements = useBodyMeasurements();
  const [form, setForm] = useState<{ original: BodyMeasurement | null } | null>(null);

  const openForm = (original: BodyMeasurement | null) => {
    setForm({ original });
    window.scrollTo({ top: 0 });
  };

  if (form) {
    return <MeasurementForm original={form.original} onClose={() => setForm(null)} />;
  }

  return (
    <div>
      <Link
        href="/progress"
        className="tap -my-2 -ms-2 mb-1 inline-flex h-11 items-center gap-1.5 rounded-xl px-2 text-[14px] font-semibold text-muted hover:text-foreground"
      >
        <ChevronIcon className="h-4 w-4" />
        חזרה להתקדמות
      </Link>
      <PageHeader
        title="מדדי גוף"
        subtitle="משקל והיקפים, מתי שנוח לך"
        action={
          <Button className="shrink-0" onClick={() => openForm(null)}>
            <PlusIcon className="h-4 w-4" /> הוספת מדידה
          </Button>
        }
      />
      {isClient && <Overview measurements={measurements} onEdit={openForm} />}
    </div>
  );
}

function Overview({
  measurements,
  onEdit,
}: {
  measurements: BodyMeasurement[];
  onEdit: (measurement: BodyMeasurement) => void;
}) {
  const weight = useCurrentBodyWeight();
  const [metric, setMetric] = useState<BodyMetric>("weightKg");
  const [range, setRange] = useState<ProgressRange>("3m");
  const [shown, setShown] = useState(PAGE);

  if (measurements.length === 0 && !weight) {
    return (
      <EmptyState
        accent={ACCENT}
        accentSoft="var(--accent-learn-soft)"
        icon={<FigureIcon className="h-7 w-7" />}
        title="אין עדיין מדידות"
        description="אפשר לרשום משקל, היקפים או רק אחד מהם."
      />
    );
  }

  const { label, unit } = BODY_METRICS.find((m) => m.key === metric)!;
  const { points, change } = bodyTrend(measurements, metric, range);
  const latest = latestValue(measurements, metric);
  const inRange = measurementsInRange(measurements, range);

  const tile = ({ key, label, unit }: (typeof BODY_METRICS)[number]) => {
    const last =
      key === "weightKg"
        ? weight && { value: weight.kg, date: weight.date }
        : latestValue(measurements, key);
    const active = metric === key;
    return (
      <button
        key={key}
        type="button"
        aria-pressed={active}
        data-metric={key}
        onClick={() => setMetric(key)}
        className={cn(
          "tap min-h-11 min-w-0 rounded-xl px-2 py-2 text-start outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]",
          active && "bg-[color:var(--accent-learn-soft)]",
        )}
      >
        <span
          className={cn(
            "block text-[11.5px] font-semibold",
            active ? "text-foreground" : "text-muted",
          )}
        >
          {label}
        </span>
        <span
          className={cn(
            "block whitespace-nowrap font-extrabold leading-tight tabular-nums text-foreground",
            key === "weightKg" ? "text-[26px]" : "text-[17px]",
          )}
        >
          {last ? last.value : "—"}
          {last && key === "weightKg" && (
            <span className="ms-1 text-[13px] font-medium text-muted">{unit}</span>
          )}
        </span>
        <span className="block text-[11px] leading-snug tabular-nums text-muted">
          {!last ? "לא נמדד" : last.date ? dayMonth(last.date) : "מהפרופיל, ללא תאריך"}
        </span>
      </button>
    );
  };

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Card data-testid="body-latest" className="p-3">
          <h2 className="px-2 pb-1 text-[12px] text-muted">מדידה אחרונה · היקפים בס&quot;מ</h2>
          <div role="group" aria-label="מדד">
            <div className="grid">{tile(BODY_METRICS[0])}</div>
            <div className="mt-1 grid grid-cols-4 gap-1">{BODY_METRICS.slice(1).map(tile)}</div>
          </div>
        </Card>

        {measurements.length > 0 && (
          <>
            <RangeFilter
              range={range}
              onRange={(next) => {
                setRange(next);
                setShown(PAGE);
              }}
            />
            <Card data-testid="body-trend" className="p-3">
              {points.length === 0 ? (
                <p className="rounded-xl bg-surface-2 px-4 py-8 text-center text-[13px] leading-relaxed text-muted">
                  {latest
                    ? `אין מדידות של ${label} בתקופה הזו. האחרונה: ${dayMonth(latest.date)}.`
                    : `עדיין אין מדידות עם תאריך של ${label}.`}
                </p>
              ) : (
                <>
                  <DateChart
                    key={`${metric}-${range}`}
                    testId="body-chart"
                    name={`${label}, לפי תאריך`}
                    color={ACCENT}
                    gapDays={GAP_DAYS}
                    points={points.map((p) => ({ ...p, label: `${p.value} ${unit}` }))}
                  />
                  <p
                    data-testid="body-change"
                    className="mt-2 px-1 text-[12.5px] leading-relaxed tabular-nums text-muted"
                  >
                    {change === null ? (
                      "מדידה אחת בתקופה הזו. שינוי יופיע מהמדידה השנייה."
                    ) : (
                      <>
                        <span className="font-bold text-foreground">
                          {change === 0 ? "ללא שינוי" : `שינוי של ${signed(change)} ${unit}`}
                        </span>
                        {` בין ${dayMonth(points[0].date)} ל־${dayMonth(points[points.length - 1].date)}`}
                      </>
                    )}
                  </p>
                </>
              )}
            </Card>
          </>
        )}
      </div>

      {inRange.length > 0 && (
        <section>
          <SectionHeader title="היסטוריית מדידות" accent={ACCENT} />
          <ul className="space-y-2.5">
            {inRange.slice(0, shown).map((m) => (
              <li
                key={m.id}
                data-testid="body-measurement"
                className="flex items-center gap-2 rounded-2xl border border-border bg-surface py-2 pe-1.5 ps-3.5 shadow-soft"
              >
                <div className="min-w-0 flex-1">
                  <h3 className="text-[13.5px] font-bold text-foreground">{fullDate(m.date)}</h3>
                  <p className="mt-0.5 text-[12.5px] leading-relaxed tabular-nums text-muted">
                    {BODY_METRICS.filter(({ key }) => m[key] !== undefined)
                      .map(({ key, label, unit }) => `${label}\u00a0${m[key]}\u00a0${unit}`)
                      .join(" · ")}
                  </p>
                </div>
                <ActionMenu
                  label={`אפשרויות למדידה מ${fullDate(m.date)}`}
                  first={{ label: "עריכה", icon: PencilIcon, onAction: () => onEdit(m) }}
                  actionLabel="מחיקת מדידה"
                  onAction={() => removeBodyMeasurement(m.id)}
                  className="tap flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:text-foreground"
                >
                  <MoreIcon className="h-5 w-5" />
                </ActionMenu>
              </li>
            ))}
          </ul>
          {inRange.length > shown && (
            <Button
              variant="secondary"
              className="mt-3 w-full"
              onClick={() => setShown(shown + PAGE)}
            >
              הצג מדידות קודמות
            </Button>
          )}
        </section>
      )}
    </div>
  );
}
