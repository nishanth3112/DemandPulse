import type { Overview } from "@/lib/data/schemas";

type Weekly = Overview["weekly"];
export type Measure = "revenue" | "baskets";
export const MEASURES = ["revenue", "baskets"] as const;
const ROLLING = 13;
const SPARK_WEEKS = 26;

function byWeek(rows: Weekly) {
  const weeks = new Map<number, { week_idx: number; week_start: string; revenue: number; baskets: number; stores: number }>();
  for (const r of rows) {
    const w = weeks.get(r.week_idx) ?? { week_idx: r.week_idx, week_start: r.week_start, revenue: 0, baskets: 0, stores: 0 };
    w.revenue += r.revenue;
    w.baskets += r.baskets;
    w.stores += r.stores;
    weeks.set(r.week_idx, w);
  }
  return [...weeks.values()].sort((a, b) => a.week_idx - b.week_idx);
}

export function weeklySeries(
  weekly: Weekly,
  { region, format, measure }: { region: string | null; format: string | null; measure: Measure },
) {
  const rows = weekly.filter((r) => (region === null || r.store_region === region) && (format === null || r.store_format === format));
  const weeks = byWeek(rows);
  const byIdx = new Map(weeks.map((w) => [w.week_idx, w]));
  return weeks.map((w) => {
    const window = Array.from({ length: ROLLING }, (_, k) => byIdx.get(w.week_idx - k));
    const full = window.every((x) => x !== undefined);
    return {
      week_idx: w.week_idx,
      week_start: w.week_start,
      value: w[measure],
      rolling: full ? window.reduce((a, x) => a + (x?.[measure] ?? 0), 0) / ROLLING : null,
    };
  });
}

export function kpiSparks(weekly: Weekly) {
  const weeks = byWeek(weekly).slice(-SPARK_WEEKS);
  return {
    revenue: weeks.map((w) => w.revenue),
    baskets: weeks.map((w) => w.baskets),
    avgBasket: weeks.map((w) => (w.baskets ? w.revenue / w.baskets : 0)),
    stores: weeks.map((w) => w.stores),
  };
}

export function missionShares(missions: Overview["missions"], format: string | null) {
  const rows = missions.filter((m) => format === null || m.store_format === format);
  const total = rows.reduce((a, m) => a + m.revenue, 0) || 1;
  const grouped = new Map<string, { mission: string; type: string; share: number }>();
  for (const m of rows) {
    const key = `${m.basket_dominant_mission}|${m.basket_type}`;
    const g = grouped.get(key) ?? { mission: m.basket_dominant_mission, type: m.basket_type, share: 0 };
    g.share += m.revenue / total;
    grouped.set(key, g);
  }
  return [...grouped.values()];
}

export function tradingMatrix(trading: Overview["trading"], format: string) {
  const rows = trading.filter((t) => t.store_format === format);
  const cell = new Map(rows.map((t) => [`${t.shop_weekday}|${t.shop_hour}`, t.revenue_share_of_format]));
  return {
    weekdays: [...new Set(rows.map((t) => t.shop_weekday))].sort((a, b) => a - b),
    hours: [...new Set(rows.map((t) => t.shop_hour))].sort((a, b) => a - b),
    value: (weekday: number, hour: number) => cell.get(`${weekday}|${hour}`) ?? null,
    max: Math.max(0, ...rows.map((t) => t.revenue_share_of_format ?? 0)),
  };
}

/** "Unclassified" for the dataset's XX code. */
export const missionLabel = (code: string) => (code === "XX" ? "Unclassified" : code);
