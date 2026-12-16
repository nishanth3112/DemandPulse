import { bestModel } from "@/features/forecasts/model";
import type { Forecasts, Manifest, Overview, Risk } from "@/lib/data/schemas";
import { formatPct, formatRevenue } from "@/lib/format";

export type StoryPage = "overview" | "forecasts" | "risk";
export type StoryData = { overview?: Overview; forecasts?: Forecasts; risk?: Risk };

export const STEPS: { title: string; path: string; page: StoryPage; target: string }[] = [
  { title: "The revenue dip", path: "/", page: "overview", target: "Weekly revenue" },
  { title: "What drove it", path: "/", page: "overview", target: "What changed revenue" },
  { title: "Where it happened", path: "/", page: "overview", target: "Like-for-like growth by region" },
  { title: "How good the forecasts are", path: "/forecasts", page: "forecasts", target: "Forecast error by model" },
  { title: "Stores at risk", path: "/risk", page: "risk", target: "Stores most at risk" },
  { title: "Closing the gap", path: "/risk", page: "risk", target: "Scenario planner" },
];

const signed = (v: number) => `${v > 0 ? "+" : ""}${formatRevenue(v)}`;

/** Each caption reads the same default view the step navigates to (no filters set). */
export function caption(index: number, m: Manifest, d: StoryData): string | null {
  const window = m.comparisons[0];
  const view = window ? d.overview?.comparisons[window.id] : undefined;
  switch (index) {
    case 0: {
      if (!window || !view) return null;
      const k = view.kpis;
      return `${window.label}: revenue ${formatRevenue(k.revenue)}, ${formatPct(k.revenue_growth, { signed: true })}; like-for-like stores ${formatPct(k.lfl_revenue_growth, { signed: true })}.`;
    }
    case 1: {
      const deltas = view?.bridge.filter((s) => s.kind === "delta") ?? [];
      if (!deltas.length) return null;
      const top = deltas.reduce((a, b) => (Math.abs(b.value) > Math.abs(a.value) ? b : a));
      return `The largest change came from ${top.step.toLowerCase()}: ${signed(top.value)}.`;
    }
    case 2: {
      const rows = (view?.regions ?? []).filter((r) => r.lfl_revenue_growth !== null);
      if (rows.length < 2) return null;
      const sorted = [...rows].sort((a, b) => (b.lfl_revenue_growth as number) - (a.lfl_revenue_growth as number));
      const best = sorted[0]!;
      const worst = sorted.at(-1)!;
      return `Strongest region: ${best.store_region} (${formatPct(best.lfl_revenue_growth, { signed: true })}). Weakest: ${worst.store_region} (${formatPct(worst.lfl_revenue_growth, { signed: true })}).`;
    }
    case 3: {
      const board = d.forecasts?.runs.main?.leaderboard ?? [];
      const best = bestModel(board);
      if (!best) return null;
      const label = m.models.find((x) => x.id === best.model)?.label ?? best.model;
      const naive = board.find((r) => r.model === "seasonal_naive");
      const versus = naive && naive.model !== best.model ? `, against ${formatPct(naive.wape)} for the seasonal naive baseline` : "";
      return `${label} has the lowest error, ${formatPct(best.wape)} WAPE${versus}.`;
    }
    case 4: {
      const target = m.risk.targets[0];
      const origin = m.risk.origins.at(-1);
      const h = target && origin !== undefined ? d.risk?.targets[target.id]?.origins[String(origin)]?.models[m.risk.primary_model]?.headline : undefined;
      if (!target || !h) return null;
      const atRisk = h.revenue_at_risk === null ? "" : `; ${formatRevenue(h.revenue_at_risk)} of expected revenue is below target`;
      return `${h.forecast_below_target} of ${h.stores} stores are forecast below target (${target.label})${atRisk}.`;
    }
    case 5:
      return "Move the sliders to see what a change in traffic, basket size or price and mix would do to the forecast gap.";
    default:
      return null;
  }
}
