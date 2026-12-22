// Shared by the hand-drawn SVG charts.

/** Round gridline values that enclose the data, three to five of them. */
export function chartTicks(min: number, max: number, integer = false): number[] {
  const span = Math.max(max - min, 2);
  const base = 10 ** Math.floor(Math.log10(span / 2));
  const step =
    [1, 2, 2.5, 5, 10]
      .map((m) => m * base)
      .find((s) => span / s <= 3 && (!integer || Number.isInteger(s))) ?? span;
  const first = Math.max(0, Math.floor(min / step) - (min === max ? 1 : 0));
  const last = Math.max(Math.ceil(max / step), first + 2);
  return Array.from({ length: last - first + 1 }, (_, i) => +((first + i) * step).toFixed(2));
}

/** Where a key moves the selection; null for other keys. RTL: left is later. */
export function stepSelection(key: string, selected: number, last: number): number | null {
  const next =
    key === "ArrowLeft" || key === "ArrowUp"
      ? selected + 1
      : key === "ArrowRight" || key === "ArrowDown"
        ? selected - 1
        : key === "Home"
          ? 0
          : key === "End"
            ? last
            : null;
  return next === null ? null : Math.max(0, Math.min(last, next));
}
