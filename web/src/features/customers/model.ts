import type { Customers } from "@/lib/data/schemas";

export function retentionGrid(retention: Customers["retention"]) {
  const cell = new Map(retention.map((r) => [`${r.cohort_period}|${r.periods_since_first}`, r.retention_rate]));
  return {
    cohorts: [...new Set(retention.map((r) => r.cohort_period))].sort((a, b) => a - b),
    periods: [...new Set(retention.map((r) => r.periods_since_first))].sort((a, b) => a - b),
    value: (cohort: number, period: number) => cell.get(`${cohort}|${period}`) ?? null,
    baseline: new Set(retention.filter((r) => r.is_baseline_cohort).map((r) => r.cohort_period)),
  };
}

export function topSegment(segments: Customers["segments"]) {
  return [...segments].sort((a, b) => b.revenue_share - a.revenue_share)[0] ?? null;
}
