# Body measurements

`/measurements` (`components/measurements/`, `lib/body-measurements.ts`). Opened from the
habits card on `/progress` and from `/more`.

Dated body weight (kg) and waist, chest, arms and thighs (cm). Every value is optional and
one is enough. There are no targets, BMI, reminders or judgments.

## Data

`yfos:body-measurements:v1`, a list of `BodyMeasurement`: `id`, `date`, `createdAt` and
whichever of `weightKg`, `waistCm`, `chestCm`, `armsCm`, `thighsCm` were measured.

- A value that wasn't measured is absent. It is shown as "—" and has no point in the chart.
- One measurement per day. Adding to a day that has one fills in and replaces only what was
  entered. An edit can't move a measurement onto another one's day.
- Dates are local, up to today. The form's limits only catch typing mistakes.
- Backed up as `bodyMeasurements`. Older backups don't have it, and leave it alone.

## Current body weight

`currentBodyWeight` is the only definition, read through `useCurrentBodyWeight`:

1. The latest dated measurement with a weight.
2. Until there is one, the weight in the training profile, shown as undated. It is never
   turned into a measurement and isn't in the chart.
3. Otherwise unknown.

Once there is a dated weight, the profile shows it and its own field is read-only. The stored
profile weight stays, and is used again if all dated weights are deleted.

`settings.bodyWeightKg` is an input of the protein calculator only. It is never a
measurement and is never shown as the current weight.

## Trends

The period filter is the one on [`/progress`](PROGRESS.md). The chart is
`components/ui/DateChart.tsx`, shared with the exercise history. The change is the last minus
the first measurement inside the period, with both dates, and needs two. The line breaks
where more than 10 weeks passed between measurements.

Checks: `e2e/body-measurements.spec.ts`.
