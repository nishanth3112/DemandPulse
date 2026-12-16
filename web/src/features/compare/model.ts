import type { StoreFile } from "@/lib/data/schemas";
import { formatNumber, formatPct, formatRevenue } from "@/lib/format";

export const MAX_COMPARE = 4;
export const COMPARE_COLORS = ["var(--accent)", "#6366F1", "#F59E0B", "#EC4899"];

export function parseCompare(raw: string | null, codes: readonly string[]): string[] {
  if (!raw) return [];
  const known = new Set(codes);
  return [...new Set(raw.split(",").map((c) => c.trim()).filter((c) => known.has(c)))].slice(0, MAX_COMPARE);
}

export type Better = "high" | "low";

/** Indices of the best values; empty when fewer than two stores have a value or all values tie. */
export function bestIndices(values: (number | null)[], better: Better): Set<number> {
  const present = values.filter((v): v is number => v !== null);
  if (present.length < 2) return new Set();
  const target = better === "high" ? Math.max(...present) : Math.min(...present);
  if (present.every((v) => v === target)) return new Set();
  return new Set(values.flatMap((v, i) => (v === target ? [i] : [])));
}

type Card = StoreFile["scorecard"][number];
type Metric = {
  key: string;
  label: string;
  better: Better;
  sameRegionOnly?: boolean;
  value: (card: Card | null, wape: number | null) => number | null;
  show: (card: Card | null, wape: number | null) => string;
};

export const METRICS: Metric[] = [
  { key: "revenue", label: "Revenue", better: "high", value: (c) => c?.current_revenue ?? null, show: (c) => formatRevenue(c?.current_revenue) },
  { key: "growth", label: "Revenue growth", better: "high", value: (c) => c?.revenue_growth ?? null, show: (c) => formatPct(c?.revenue_growth, { signed: true }) },
  { key: "baskets", label: "Basket growth", better: "high", value: (c) => c?.basket_growth ?? null, show: (c) => formatPct(c?.basket_growth, { signed: true }) },
  { key: "basket", label: "Average basket", better: "high", value: (c) => c?.current_avg_basket_value ?? null, show: (c) => formatNumber(c?.current_avg_basket_value) },
  { key: "units", label: "Units per basket", better: "high", value: (c) => c?.current_units_per_basket ?? null, show: (c) => formatNumber(c?.current_units_per_basket, 1) },
  { key: "loyalty", label: "Loyalty share", better: "high", value: (c) => c?.current_loyalty_share ?? null, show: (c) => formatPct(c?.current_loyalty_share) },
  { key: "index", label: "Index vs format", better: "high", value: (c) => c?.revenue_index_vs_format ?? null, show: (c) => formatNumber(c?.revenue_index_vs_format, 0) },
  {
    key: "rank", label: "Rank in region", better: "low", sameRegionOnly: true, value: (c) => c?.revenue_rank_in_region ?? null,
    show: (c) => (c?.revenue_rank_in_region == null ? "n/a" : `${c.revenue_rank_in_region} of ${c.trading_stores_in_region ?? "n/a"}`),
  },
  { key: "wape", label: "Forecast error (WAPE)", better: "low", value: (_c, w) => w, show: (_c, w) => formatPct(w) },
];

export function compareRows(cards: (Card | null)[], wapes: (number | null)[], regions: string[]) {
  const oneRegion = regions.length >= 2 && regions.every((r) => r === regions[0]);
  return METRICS.map((m) => {
    const values = cards.map((c, i) => m.value(c, wapes[i] ?? null));
    const best = m.sameRegionOnly && !oneRegion ? new Set<number>() : bestIndices(values, m.better);
    return { key: m.key, label: m.label, display: cards.map((c, i) => m.show(c, wapes[i] ?? null)), best };
  });
}

export type TrendPoint = { week_idx: number; week_start: string } & Record<string, number | string>;

export function mergeWeekly(files: StoreFile[]): TrendPoint[] {
  const byWeek = new Map<number, TrendPoint>();
  for (const f of files) {
    for (const w of f.weekly) {
      const row = byWeek.get(w.week_idx) ?? { week_idx: w.week_idx, week_start: w.week_start };
      row[f.profile.store_code] = w.revenue;
      byWeek.set(w.week_idx, row);
    }
  }
  return [...byWeek.values()].sort((a, b) => a.week_idx - b.week_idx);
}
