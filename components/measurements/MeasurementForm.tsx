"use client";

import { useState } from "react";
import type { BodyMeasurement, BodyMetric, BodyValues } from "@/lib/fitness-types";
import { BODY_METRICS, parseMeasure } from "@/lib/body-measurements";
import { saveBodyMeasurement, useBodyMeasurements } from "@/lib/fitness-store";
import { useToday } from "@/lib/use-today";
import { useUnsavedGuard } from "@/lib/use-unsaved-guard";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Label } from "@/components/ui/Field";
import { SaveError } from "@/components/ui/SaveError";

const MIN_DATE = "2000-01-01";
const ERROR = "mt-1.5 text-[12.5px] text-red-600 dark:text-red-400";

type Fields = Record<BodyMetric, string>;

const toFields = (measurement: BodyMeasurement | null) =>
  Object.fromEntries(
    BODY_METRICS.map(({ key }) => [key, String(measurement?.[key] ?? "")]),
  ) as Fields;

/** Adds a measurement, or edits `original`. Every value is optional; one is enough. */
export function MeasurementForm({
  original,
  onClose,
}: {
  original: BodyMeasurement | null;
  onClose: () => void;
}) {
  const today = useToday();
  const measurements = useBodyMeasurements();
  const [initial] = useState(() => ({ date: original?.date ?? today, fields: toFields(original) }));
  const [date, setDate] = useState(initial.date);
  const [fields, setFields] = useState(initial.fields);
  const [failed, setFailed] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);

  const dirty =
    date !== initial.date || BODY_METRICS.some(({ key }) => fields[key] !== initial.fields[key]);
  const { blocked, stay, release } = useUnsavedGuard(dirty, onClose);

  const values: BodyValues = {};
  const invalid = new Set<BodyMetric>();
  for (const { key, min, max } of BODY_METRICS) {
    const value = parseMeasure(fields[key]);
    if (value === null) continue;
    // What is already stored stays valid.
    if (fields[key] === initial.fields[key] || (value >= min && value <= max)) values[key] = value;
    else invalid.add(key);
  }
  const dateOk = date === original?.date || (date >= MIN_DATE && date <= today);
  const sameDay = measurements.find((m) => m.date === date && m.id !== original?.id);
  const dayTaken = original !== null && sameDay !== undefined;
  const canSave =
    dateOk && !dayTaken && invalid.size === 0 && Object.keys(values).length > 0;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    if (!dirty || saveBodyMeasurement(original?.id ?? null, date, values)) release(onClose);
    else setFailed(true);
  };

  const field = ({ key, label, unit, min, max }: (typeof BODY_METRICS)[number]) => (
    <div key={key}>
      <Label htmlFor={`measure-${key}`}>
        {label} ({unit})
      </Label>
      <Input
        id={`measure-${key}`}
        inputMode="decimal"
        autoComplete="off"
        maxLength={6}
        dir="ltr"
        className="text-center font-semibold tabular-nums"
        value={fields[key]}
        onChange={(e) => setFields((prev) => ({ ...prev, [key]: e.target.value }))}
        aria-invalid={invalid.has(key)}
        aria-describedby={invalid.has(key) ? `measure-${key}-error` : undefined}
      />
      {invalid.has(key) && (
        <p id={`measure-${key}-error`} className={ERROR}>
          מספר בין {min} ל־{max}.
        </p>
      )}
    </div>
  );

  return (
    <form onSubmit={submit} noValidate>
      <Card className="space-y-4">
        <h1 className="text-[18px] font-extrabold text-foreground">
          {original ? "עריכת מדידה" : "הוספת מדידה"}
        </h1>
        <div>
          <Label htmlFor="measure-date">תאריך</Label>
          <Input
            id="measure-date"
            type="date"
            min={MIN_DATE}
            max={today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-invalid={!dateOk || dayTaken}
            aria-describedby="measure-date-note"
            className="min-w-0 appearance-none dark:[color-scheme:dark]"
          />
          <div id="measure-date-note">
            {!dateOk ? (
              <p className={ERROR}>בחר תאריך תקין, עד היום.</p>
            ) : dayTaken ? (
              <p className={ERROR}>כבר יש מדידה ביום הזה. אפשר לערוך אותה מהרשימה.</p>
            ) : (
              sameDay && (
                <p className="mt-1.5 text-[12.5px] text-muted">
                  כבר יש מדידה ביום הזה. ערכים שתזין יתווספו אליה או יחליפו את הקיימים.
                </p>
              )
            )}
          </div>
        </div>
        {field(BODY_METRICS[0])}
        <fieldset>
          <legend className="mb-2 text-[13px] font-bold text-foreground">היקפים, לא חובה</legend>
          <div className="grid grid-cols-2 gap-3">{BODY_METRICS.slice(1).map(field)}</div>
        </fieldset>
        <p className="text-[12px] text-muted">אפשר למלא רק חלק. מה שנשאר ריק נשאר לא ידוע.</p>
        <SaveError show={failed} />
        <div className="flex gap-2">
          <Button type="submit" className="flex-1" disabled={!canSave}>
            שמירה
          </Button>
          <Button
            variant="secondary"
            type="button"
            onClick={() => (dirty ? setDiscardOpen(true) : release(onClose))}
          >
            ביטול
          </Button>
        </div>
      </Card>

      <ConfirmDialog
        open={discardOpen || !!blocked}
        title="לצאת בלי לשמור?"
        description="מה שהזנת לא נשמר, ויאבד אם תצא."
        confirmLabel="צא בלי לשמור"
        cancelLabel="המשך לערוך"
        tone="danger"
        onConfirm={() => {
          if (!blocked) return release(onClose);
          stay();
          blocked.leave();
        }}
        onCancel={() => {
          setDiscardOpen(false);
          stay();
        }}
      />
    </form>
  );
}
