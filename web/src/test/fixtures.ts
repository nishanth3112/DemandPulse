import type { Customers, Forecasts, Manifest, Overview, Risk, StoreFile, StoresPage } from "@/lib/data/schemas";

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
    { store_code: "STORE00003", store_region: "E01", store_format: "SS", lifecycle: "opened_in_period" },
  ],
  regions,
  formats,
  comparisons: [
    { id: "window_vs_year_ago", label: "Last 13 weeks vs the same weeks a year earlier", current_from: 18, current_to: 30, base_from: 1, base_to: 13 },
    { id: "window_vs_prior", label: "Last 13 weeks vs the previous 13 weeks", current_from: 18, current_to: 30, base_from: 5, base_to: 17 },
  ],
  runs: [{ id: "main", origins: [17] }, { id: "robustness", origins: [13] }],
  models: [
    { id: "ensemble", label: "Ensemble" }, { id: "lightgbm", label: "LightGBM" },
    { id: "seasonal_naive", label: "Seasonal naive" }, { id: "trailing_mean_13", label: "13-week trailing mean" },
  ],
  risk: {
    primary_model: "ensemble",
    targets: [{ id: "flat_yoy", label: "Flat: same weeks last year" }, { id: "trailing_growth", label: "Trailing growth: last year grown by recent network growth" }],
    origins: [13, 17],
    models: [{ id: "ensemble", label: "Ensemble" }, { id: "own_trend", label: "Own-trend baseline" }],
  },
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

const card = (code: string, region: string, format: string, lifecycle: string, revenue: number, growth: number | null, lfl: boolean) => ({
  store_code: code, store_region: region, store_format: format, lifecycle, is_lfl: lfl,
  current_revenue: revenue, revenue_growth: growth, basket_growth: growth === null ? null : growth / 2,
  current_avg_basket_value: 12.5, revenue_index_vs_format: 100 + (growth ?? 0) * 100, lfl_growth_zscore: growth === null ? null : growth * 10,
});

export const storesFixture: StoresPage = {
  comparisons: {
    window_vs_year_ago: [
      card("STORE00001", "E01", "LS", "open_throughout", 150_000, -0.04, true),
      card("STORE00002", "W02", "SS", "open_throughout", 90_000, 0.03, true),
      card("STORE00003", "E01", "SS", "opened_in_period", 20_000, null, false),
    ],
    window_vs_prior: [
      card("STORE00001", "E01", "LS", "open_throughout", 150_000, 0.05, true),
      card("STORE00002", "W02", "SS", "open_throughout", 90_000, 0.06, true),
      card("STORE00003", "E01", "SS", "opened_in_period", 20_000, 0.5, true),
    ],
  },
};

const levelRows = (wapes: Record<string, number>) => Object.entries(wapes).map(([model, wape]) => ({ model, wape }));

function run(scale: number) {
  const models = { ensemble: 0.178 * scale, lightgbm: 0.193 * scale, seasonal_naive: 0.217 * scale, trailing_mean_13: 0.209 * scale };
  return {
    leaderboard: levelRows(models).map((r) => ({ ...r, bias: -0.01, mase_mean: 0.9, series: 1000 })).sort((a, b) => a.wape - b.wape),
    levels: ["Series (store x category)", "Store", "Category", "Network"].flatMap((level, i) =>
      levelRows(models).map((r) => ({ ...r, wape: r.wape / (i + 1), level })),
    ),
    horizon: ["weeks 1-4", "weeks 5-8", "weeks 9-13"].flatMap((b, i) => levelRows(models).map((r) => ({ model: r.model, horizon_bucket: b, wape: r.wape + i * 0.01, bias: 0 }))),
    format: ["LS", "SS"].flatMap((f) => levelRows(models).map((r) => ({ model: r.model, store_format: f, wape: r.wape, bias: 0 }))),
    origin: levelRows(models).map((r) => ({ model: r.model, origin: 17, wape: r.wape, bias: 0 })),
    vs_baseline: ["ensemble", "lightgbm", "trailing_mean_13"].map((m) => ({
      model: m, baseline: "seasonal_naive", improvement: 0.18, ci_low: 0.17, ci_high: 0.19, win_rate: 0.84, distinguishable: true,
    })),
    network: ["ensemble", "seasonal_naive"].flatMap((model) =>
      Array.from({ length: 13 }, (_, k) => ({ model, origin: 17, week_idx: 18 + k, week_start: week(18 + k), actual: 20_000 + k * 50, forecast: 20_100 + k * 40 })),
    ),
    store_ranks: ["STORE00001", "STORE00002", "STORE00003"].flatMap((code, i) =>
      Object.keys(models).map((model) => ({ origin: 17, model, store_code: code, wape: 0.08 + i * 0.02, bias: 0 })),
    ),
  };
}

export const forecastsFixture: Forecasts = { runs: { main: run(1), robustness: run(1.05) } };

const riskStore = (code: string, region: string, format: string, shortfall: number, p: number | null, missed: boolean) => ({
  store_code: code, store_region: region, store_format: format, target: 100_000, forecast: 100_000 - shortfall,
  forecast_shortfall: shortfall, relative_gap: shortfall / 100_000, p_shortfall: p, revenue_at_risk: p === null ? null : Math.max(shortfall, 0) * p,
  actual: 100_000 - shortfall * 0.8, realised_miss: missed,
});

const riskModel = (scale: number) => ({
  headline: { stores: 3, forecast_below_target: 2, revenue_at_risk: 16_500 * scale, missed_in_hindsight: 2 / 3 },
  stores: [
    riskStore("STORE00001", "E01", "LS", 15_000 * scale, 0.9, true),
    riskStore("STORE00002", "W02", "SS", 5_000 * scale, 0.6, true),
    riskStore("STORE00003", "E01", "SS", -2_000, 0.2, false),
  ],
});

export const riskFixture: Risk = {
  targets: Object.fromEntries(
    ["flat_yoy", "trailing_growth"].map((t, ti) => [
      t,
      { origins: Object.fromEntries(["13", "17"].map((o) => [o, { models: { ensemble: riskModel(1 + ti), own_trend: riskModel(0.5) } }])) },
    ]),
  ),
  ranking: ["store", "store x category"].flatMap((grain) =>
    ["flat_yoy", "trailing_growth"].flatMap((target_def) =>
      [0.05, 0.1, 0.2].flatMap((k_fraction) => [
        { model: "ensemble", score: "relative_gap", precision: 0.96, model_label: "Ensemble", score_label: "Gap as share of target" },
        { model: "ensemble", score: "p_shortfall", precision: 0.95, model_label: "Ensemble", score_label: "Probability of shortfall" },
        { model: "own_trend", score: "relative_gap", precision: 0.85, model_label: "Own-trend baseline", score_label: "Gap as share of target" },
        { model: "random", score: "random", precision: 0.65, model_label: "Random", score_label: "Random" },
      ].map((r) => ({ ...r, grain, target_def, k_fraction, origins: 3, base_rate: 0.65, recall: 0.15, lift: r.precision / 0.65, capture: 0.22 }))),
    ),
  ),
  classifier: {
    store: Object.fromEntries(["flat_yoy", "trailing_growth"].map((t) => [t, {
      metrics: { brier_calibrated_comparable: 0.266, brier_forecast_probability: 0.252 },
      verdict: "Calibrated classifier Brier 0.266 did not beat the forecast probability 0.252 (lower is better); on one test window this is a single check.",
    }])),
    store_category: { skipped: "not enough history" },
  },
  recommendations: [
    { model: "ensemble", origin: 17, target_def: "flat_yoy", rank: 1, store_code: "STORE00001", store_region: "E01", store_format: "LS", forecast_gap: 15_000, p_shortfall: 0.9, dominant_driver: "basket_size", evidence: "Basket size fell 6% while traffic held." },
    { model: "ensemble", origin: 17, target_def: "flat_yoy", rank: 2, store_code: "STORE00002", store_region: "W02", store_format: "SS", forecast_gap: 5_000, p_shortfall: 0.6, dominant_driver: null, evidence: "No single driver dominates." },
  ],
};

export const customersFixture: Customers = {
  segments: [
    { rfm_segment: "Champions", customers: 107_028, customer_share: 0.247, revenue: 300_000, revenue_share: 0.607, avg_baskets: 40, avg_revenue: 2.8, avg_recency_weeks: 1.2 },
    { rfm_segment: "Loyal", customers: 59_723, customer_share: 0.138, revenue: 90_000, revenue_share: 0.186, avg_baskets: 20, avg_revenue: 1.5, avg_recency_weeks: 2 },
    { rfm_segment: "Hibernating", customers: 124_805, customer_share: 0.288, revenue: 16_000, revenue_share: 0.033, avg_baskets: 2, avg_revenue: 0.1, avg_recency_weeks: 40 },
  ],
  retention: [1, 2].flatMap((cohort) =>
    [0, 1, 2].map((p) => ({ cohort_period: cohort, periods_since_first: p, retention_rate: p === 0 ? 1 : 0.6 - p * 0.1, cohort_customers: 1000, is_baseline_cohort: cohort === 1 })),
  ),
  coverage: { revenue_share: 0.8042, basket_share: 0.7949 },
};

export const storeFileFixture: StoreFile = {
  profile: { store_code: "STORE00001", store_region: "E01", store_format: "LS", lifecycle: "open_throughout", first_week_idx: 1, last_week_idx: 30, weeks_active: 30 },
  weekly: Array.from({ length: 30 }, (_, k) => ({ week_idx: k + 1, week_start: week(k + 1), revenue: 5000 + k * 10, baskets: 400, units: 2000 })),
  scorecard: ["window_vs_year_ago", "window_vs_prior"].map((comparison, i) => ({
    comparison, is_lfl: true, current_revenue: 150_000, base_revenue: 156_000, revenue_growth: i ? 0.05 : -0.04, basket_growth: -0.02,
    current_avg_basket_value: 12.5, current_units_per_basket: 5.1, current_loyalty_share: 0.8, revenue_index_vs_format: 96,
    revenue_rank_in_region: 4, trading_stores_in_region: 60,
  })),
  drivers: ["window_vs_year_ago", "window_vs_prior"].map((comparison) => ({
    comparison, base_revenue: 156_000, current_revenue: 150_000, trading_weeks_effect: 0, traffic_effect: -1_000,
    basket_size_effect: -6_000, price_mix_effect: 1_000, new_store_effect: 0, closed_store_effect: 0,
  })),
  forecasts: ["main", "robustness"].flatMap((r) =>
    ["ensemble", "seasonal_naive"].flatMap((model) =>
      Array.from({ length: 13 }, (_, k) => ({ run: r, model, origin: r === "main" ? 17 : 13, week_idx: 18 + k, week_start: week(18 + k), actual: 5200 + k * 10, forecast: 5100 + k * 12 })),
    ),
  ),
  risk: ["flat_yoy", "trailing_growth"].map((target_def) => ({
    model: "ensemble", origin: 17, target_def, target: 100_000, forecast: 85_000, forecast_shortfall: 15_000, relative_gap: 0.15, p_shortfall: 0.9, realised_miss: true,
  })),
};
