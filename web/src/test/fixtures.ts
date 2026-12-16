import type { Manifest, Overview } from "@/lib/data/schemas";

const regions = ["E01", "W02"];
const formats = ["LS", "SS"];

export const manifestFixture: Manifest = {
  schema_version: 1,
  snapshot_created_at: "2026-10-24T00:32:16+00:00",
  exported_at: "2026-12-16T00:00:00+00:00",
  synthetic: true,
  weeks: { count: 30, first: "2006-04-10", last: "2006-10-30" },
  stores: [
    { store_code: "STORE00001", store_region: "E01", store_format: "LS", lifecycle: "open_throughout" },
    { store_code: "STORE00002", store_region: "W02", store_format: "SS", lifecycle: "open_throughout" },
  ],
  regions,
  formats,
  comparisons: [
    { id: "window_vs_year_ago", label: "Last 13 weeks vs the same weeks a year earlier", current_from: 18, current_to: 30, base_from: 1, base_to: 13 },
    { id: "window_vs_prior", label: "Last 13 weeks vs the previous 13 weeks", current_from: 18, current_to: 30, base_from: 5, base_to: 17 },
  ],
  runs: [{ id: "main", origins: [17] }],
  models: [{ id: "ensemble", label: "Ensemble" }],
  risk: { primary_model: "ensemble", targets: [{ id: "flat_yoy", label: "Flat: same weeks last year" }], origins: [17], models: [{ id: "ensemble", label: "Ensemble" }] },
  files: {},
  store_files: 2,
};

const week = (i: number) => new Date(Date.UTC(2006, 3, 10 + 7 * (i - 1))).toISOString().slice(0, 10);

function comparison(revenue: number, growth: number) {
  return {
    kpis: {
      revenue, base_revenue: revenue / (1 + growth), revenue_growth: growth, lfl_revenue_growth: growth - 0.001,
      baskets: revenue / 12.5, basket_growth: growth / 2, avg_basket_value: 12.5, avg_basket_value_growth: growth / 2,
      stores: 2, lfl_stores: 2,
    },
    bridge: [
      { step: "Base period", value: revenue / (1 + growth), kind: "total" as const },
      { step: "Traffic (baskets per week)", value: -1200, kind: "delta" as const },
      { step: "Price and mix (revenue per unit)", value: revenue - revenue / (1 + growth) + 1200, kind: "delta" as const },
      { step: "Current period", value: revenue, kind: "total" as const },
    ],
    regions: regions.map((r, i) => ({
      store_region: r, stores_current: 1, lfl_stores: 1, current_revenue: revenue / 2,
      revenue_growth: growth + (i ? -0.01 : 0.01), lfl_revenue_growth: growth + (i ? -0.01 : 0.01),
      basket_growth: growth / 2, current_avg_basket_value: 12.5,
    })),
    categories: [
      { prod_code_30: "G00004", revenue_growth: -0.05, current_share: 0.14, contribution_to_growth_pp: -0.78 },
      { prod_code_30: "G00028", revenue_growth: 0.13, current_share: 0.04, contribution_to_growth_pp: 0.54 },
    ],
    mix: regions.flatMap((r, i) => [
      { store_region: r, prod_code_30: "G00004", mix_index: i ? 92 : 108 },
      { store_region: r, prod_code_30: "G00028", mix_index: null },
    ]),
  };
}

export const overviewFixture: Overview = {
  comparisons: {
    window_vs_year_ago: comparison(260_000, -0.0112),
    window_vs_prior: comparison(260_000, 0.0584),
  },
  weekly: Array.from({ length: 30 }, (_, k) => k + 1).flatMap((i) =>
    regions.flatMap((r) =>
      formats.map((f) => ({
        week_idx: i, week_start: week(i), store_region: r, store_format: f,
        revenue: 5000 + i * 10 + (r === "E01" ? 100 : 0) + (f === "LS" ? 50 : 0), baskets: 400 + i, stores: 1,
      })),
    ),
  ),
  trading: formats.flatMap((f) =>
    [1, 2].flatMap((d) => [9, 10].map((h) => ({ store_format: f, shop_weekday: d, shop_hour: h, revenue_share_of_format: 0.25 }))),
  ),
  missions: formats.flatMap((f) => [
    { store_format: f, basket_dominant_mission: "Fresh", basket_type: "Top Up", revenue: 300 },
    { store_format: f, basket_dominant_mission: "Grocery", basket_type: "Full Shop", revenue: 700 },
  ]),
};
