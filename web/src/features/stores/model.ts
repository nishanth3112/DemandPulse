import { formatNumber, formatPct, formatRevenue } from "@/lib/format";
import type { Forecasts, StoreFile, StoresPage } from "@/lib/data/schemas";

export type ScorecardRow = StoresPage["comparisons"][string][number];
export const SORT_KEYS = [
  "store_code", "store_region", "store_format", "current_revenue", "revenue_growth", "basket_growth",
  "current_avg_basket_value", "revenue_index_vs_format",
] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export const SCORECARD_CSV_COLUMNS = [
  { key: "store", label: "Store" },
  { key: "region", label: "Region" },
  { key: "format", label: "Format" },
  { key: "lifecycle", label: "Lifecycle" },
  { key: "lfl", label: "Like-for-like" },
  { key: "revenue", label: "Revenue" },
  { key: "growth", label: "Growth" },
  { key: "basketGrowth", label: "Basket growth" },
  { key: "avgBasket", label: "Avg basket" },
  { key: "index", label: "Index vs format" },
];

export const scorecardCsvRows = (rows: ScorecardRow[]) =>
  rows.map((r) => ({
    store: r.store_code,
    region: r.store_region,
    format: r.store_format,
    lifecycle: r.lifecycle,
    lfl: r.is_lfl ? "Yes" : "No",
    revenue: formatRevenue(r.current_revenue),
    growth: formatPct(r.revenue_growth, { signed: true }),
    basketGrowth: formatPct(r.basket_growth, { signed: true }),
    avgBasket: formatNumber(r.current_avg_basket_value),
    index: r.revenue_index_vs_format === null ? "n/a" : formatNumber(r.revenue_index_vs_format, 0),
  }));

export function filterScorecard(
  rows: ScorecardRow[],
  { region, format, lfl, q }: { region: string | null; format: string | null; lfl: boolean; q: string },
) {
  const needle = q.trim().toUpperCase();
  return rows.filter(
    (r) =>
      (region === null || r.store_region === region) &&
      (format === null || r.store_format === format) &&
      (!lfl || r.is_lfl) &&
      (needle === "" || r.store_code.includes(needle)),
  );
}

export function sortScorecard(rows: ScorecardRow[], key: SortKey, dir: "asc" | "desc") {
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = a[key];
    const y = b[key];
    if (x === null) return y === null ? 0 : 1;
    if (y === null) return -1;
    return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * sign;
  });
}

export function latestForecast(file: StoreFile, run: string, model: string) {
  const rows = file.forecasts.filter((f) => f.run === run && f.model === model);
  if (!rows.length) return null;
  const origin = Math.max(...rows.map((r) => r.origin));
  const window = rows.filter((r) => r.origin === origin).sort((a, b) => a.week_idx - b.week_idx);
  const actual = window.reduce((a, r) => a + r.actual, 0);
  const error = window.reduce((a, r) => a + Math.abs(r.actual - r.forecast), 0);
  return { origin, rows: window, wape: actual > 0 ? error / actual : null };
}

export function riskStatus(file: StoreFile, model: string, origin: number, target: string) {
  return file.risk.find((r) => r.model === model && r.origin === origin && r.target_def === target) ?? null;
}

export function storeRank(ranks: Forecasts["runs"][string]["store_ranks"], origin: number, model: string, code: string) {
  const pool = ranks.filter((r) => r.origin === origin && r.model === model);
  const mine = pool.find((r) => r.store_code === code);
  if (!mine) return null;
  return { rank: pool.filter((r) => r.wape < mine.wape).length + 1, of: pool.length, wape: mine.wape };
}
