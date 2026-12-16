/** Diverging scale centred on `center` (100 = national share), saturating `span` points either side. */
export function divergingColor(value: number | null, center = 100, span = 30): string {
  if (value === null) return "var(--chip)";
  const t = Math.max(-1, Math.min(1, (value - center) / span));
  const pct = Math.round(Math.abs(t) * 100);
  const tone = t < 0 ? "var(--down)" : "var(--accent)";
  return `color-mix(in oklab, var(--panel) ${100 - pct}%, ${tone} ${pct}%)`;
}

/** Sequential scale from the panel colour to the accent, for shares between 0 and 1 of the maximum. */
export function sequentialColor(t: number | null): string {
  if (t === null) return "var(--chip)";
  const pct = Math.round(Math.max(0, Math.min(1, t)) * 100);
  return `color-mix(in oklab, var(--panel) ${100 - pct}%, var(--accent) ${pct}%)`;
}
