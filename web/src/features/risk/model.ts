import type { Risk } from "@/lib/data/schemas";

export const K_FRACTIONS = ["0.05", "0.1", "0.2"] as const;
export const GRAINS = ["store", "store x category"] as const;
export type RiskStore = Risk["targets"][string]["origins"][string]["models"][string]["stores"][number];

/** Port of demandpulse.risk.scenario: forecast × (1 + traffic) × (1 + basket size) × (1 + price/mix). */
export function customScenario(stores: { store_code: string; forecast: number; target: number }[], traffic: number, basket: number, price: number) {
  if ([traffic, basket, price].some((c) => c <= -1)) throw new Error("A driver change of -100% or less is not possible");
  const multiplier = (1 + traffic) * (1 + basket) * (1 + price);
  const rows = stores.map((s) => {
    const gap_before = Math.max(s.target - s.forecast, 0);
    const scenario_forecast = s.forecast * multiplier;
    const gap_after = Math.max(s.target - scenario_forecast, 0);
    return {
      ...s,
      required_uplift: s.forecast > 0 ? (s.target > s.forecast ? s.target / s.forecast - 1 : 0) : null,
      gap_before,
      scenario_forecast,
      gap_after,
      meets_target: scenario_forecast >= s.target,
      gap_closed_share: gap_before > 0 ? (gap_before - gap_after) / gap_before : null,
    };
  });
  const before = rows.reduce((a, r) => a + r.gap_before, 0);
  const after = rows.reduce((a, r) => a + r.gap_after, 0);
  return {
    rows,
    totals: {
      gap_before: before,
      gap_after: after,
      gap_closed_share: before ? (before - after) / before : 0,
      stores_meeting_target: rows.filter((r) => r.meets_target).length,
      stores: rows.length,
    },
  };
}

export function rankingRows(ranking: Risk["ranking"], grain: string, target: string, k: number) {
  return ranking.filter((r) => r.grain === grain && r.target_def === target && r.k_fraction === k).sort((a, b) => b.precision - a.precision);
}

export function filterRiskStores(rows: RiskStore[], region: string | null, format: string | null) {
  return rows.filter((r) => (region === null || r.store_region === region) && (format === null || r.store_format === format));
}

/** Port of demandpulse.app.risk_views.risk_headline, so the tiles can follow a region or format filter. */
export function riskHeadline(rows: RiskStore[]) {
  const atRisk = rows.flatMap((r) => (r.revenue_at_risk === null ? [] : [r.revenue_at_risk]));
  return {
    stores: rows.length,
    forecast_below_target: rows.filter((r) => r.forecast_shortfall > 0).length,
    revenue_at_risk: atRisk.length ? atRisk.reduce((a, v) => a + v, 0) : null,
    missed_in_hindsight: rows.length ? rows.filter((r) => r.realised_miss).length / rows.length : null,
  };
}
