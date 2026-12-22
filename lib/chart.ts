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

/**
 * Bézier segments of a smooth line through the points, one per gap between them. Monotone
 * (Fritsch–Carlson), so the curve never rises above or dips below the values it connects.
 */
export function monotoneSegments(points: Array<[x: number, y: number]>): string[] {
  const slopes = points
    .slice(1)
    .map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const tangents = points.map((_, i) => {
    const before = slopes[i - 1];
    const after = slopes[i];
    if (before === undefined) return after;
    if (after === undefined) return before;
    // Flat at peaks and valleys; otherwise the harmonic mean, which can't overshoot.
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  const n = (value: number) => +value.toFixed(2);
  return slopes.map((_, i) => {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const third = (x1 - x0) / 3;
    return `C${n(x0 + third)},${n(y0 + tangents[i] * third)} ${n(x1 - third)},${n(y1 - tangents[i + 1] * third)} ${n(x1)},${n(y1)}`;
  });
}
