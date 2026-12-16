type Maybe = number | null | undefined;

const missing = (v: Maybe): v is null | undefined => v === null || v === undefined || Number.isNaN(v);

/** Revenue is the dataset's spend, which has no currency: compact, never with a symbol. */
export function formatRevenue(v: Maybe): string {
  if (missing(v)) return "n/a";
  if (Math.round(Math.abs(v)) < 1000) return v.toFixed(0);
  // Pick the smallest unit whose rounded value stays below 1000, so 999_999.6 reads 1.00M, not 1000.0K.
  for (const { div, decimals, suffix } of [
    { div: 1e3, decimals: 1, suffix: "K" },
    { div: 1e6, decimals: 2, suffix: "M" },
  ]) {
    const text = (v / div).toFixed(decimals);
    if (Math.abs(Number(text)) < 1000) return `${text}${suffix}`;
  }
  return `${(v / 1e9).toFixed(2)}B`;
}

export function formatPct(v: Maybe, options: { signed?: boolean; decimals?: number } = {}): string {
  if (missing(v)) return "n/a";
  const fixed = (v * 100).toFixed(options.decimals ?? 1);
  // A value that rounds to zero is just zero: no "-0.0%", no "+0.0%".
  if (Number(fixed) === 0) return `${fixed.replace("-", "")}%`;
  return `${options.signed && v > 0 ? "+" : ""}${fixed}%`;
}

export function formatNumber(v: Maybe, decimals = 2): string {
  if (missing(v)) return "n/a";
  return v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export function formatCount(v: Maybe): string {
  if (missing(v)) return "n/a";
  return Math.round(v).toLocaleString("en-US");
}
