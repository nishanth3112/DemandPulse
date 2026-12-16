import type { Forecasts, StoreFile } from "@/lib/data/schemas";

type Run = Forecasts["runs"][string];
export const HORIZON_ORDER = ["weeks 1-4", "weeks 5-8", "weeks 9-13"];

export function bestModel(leaderboard: Run["leaderboard"]) {
  return [...leaderboard].sort((a, b) => a.wape - b.wape)[0] ?? null;
}

export function cutVsNaive(leaderboard: Run["leaderboard"]) {
  const best = bestModel(leaderboard);
  const naive = leaderboard.find((r) => r.model === "seasonal_naive");
  return best && naive && naive.wape > 0 ? 1 - best.wape / naive.wape : null;
}

export function grouped<K extends string>(rows: ({ model: string; wape: number } & Record<K, string | number>)[], by: K, models: string[]) {
  const out = new Map<string | number, Record<string, string | number>>();
  for (const r of rows) {
    if (!models.includes(r.model)) continue;
    const key = r[by];
    const row = out.get(key) ?? { [by]: key };
    row[r.model] = r.wape;
    out.set(key, row);
  }
  return [...out.values()];
}

export type Point = { week_start: string; actual?: number } & Record<string, number | string | undefined>;

function series(rows: { model: string; week_idx: number; week_start: string; actual: number; forecast: number }[], models: string[]) {
  const weeks = new Map<number, Point>();
  for (const r of rows) {
    if (!models.includes(r.model)) continue;
    const p = weeks.get(r.week_idx) ?? { week_start: r.week_start };
    p.actual = r.actual;
    p[r.model] = r.forecast;
    weeks.set(r.week_idx, p);
  }
  return [...weeks.entries()].sort(([a], [b]) => a - b).map(([, p]) => p);
}

export function networkSeries(network: Run["network"], origin: number, models: string[]) {
  return series(network.filter((r) => r.origin === origin), models);
}

export function storeSeries(file: StoreFile, run: string, origin: number, models: string[]) {
  return series(file.forecasts.filter((r) => r.run === run && r.origin === origin), models);
}

export type Labels = Record<string, string>;
export const labelOf = (labels: Labels, id: string) => labels[id] ?? id;
export const ORIGIN_SELECT = "h-11 w-full text-xs data-[size=default]:h-11 md:h-9 md:w-[140px] md:data-[size=default]:h-9";
export const shortDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function wapeOf(data: Point[], model: string) {
  let actual = 0;
  let error = 0;
  for (const p of data) {
    const f = p[model];
    if (typeof f !== "number" || p.actual === undefined) continue;
    actual += p.actual;
    error += Math.abs(p.actual - f);
  }
  return actual > 0 ? error / actual : null;
}
