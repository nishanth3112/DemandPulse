import { z } from "zod";
import { tableOf } from "./table";

export const SCHEMA_VERSION = 1;

const num = z.number();
const numOrNull = z.number().nullable();
const str = z.string();
const labelled = z.object({ id: z.string(), label: z.string() });

export const manifestSchema = z.object({
  schema_version: z.literal(SCHEMA_VERSION),
  snapshot_created_at: str,
  exported_at: str,
  synthetic: z.boolean(),
  weeks: z.object({ count: num, first: str, last: str }),
  stores: tableOf({ store_code: str, store_region: str, store_format: str, lifecycle: str }),
  regions: z.array(str),
  formats: z.array(str),
  comparisons: z.array(
    labelled.extend({ current_from: num, current_to: num, base_from: num, base_to: num }),
  ),
  runs: z.array(z.object({ id: str, origins: z.array(num) })),
  models: z.array(labelled),
  risk: z.object({
    primary_model: str,
    targets: z.array(labelled),
    origins: z.array(num),
    models: z.array(labelled),
  }),
  files: z.record(str, num),
  store_files: num,
});

const kpisSchema = z.object({
  revenue: num,
  base_revenue: num,
  revenue_growth: numOrNull,
  lfl_revenue_growth: numOrNull,
  baskets: num,
  basket_growth: numOrNull,
  avg_basket_value: num,
  avg_basket_value_growth: numOrNull,
  stores: num,
  lfl_stores: num,
});

export const overviewSchema = z.object({
  comparisons: z.record(
    str,
    z.object({
      kpis: kpisSchema,
      bridge: tableOf({ step: str, value: num, kind: z.enum(["total", "delta"]) }),
      regions: tableOf({
        store_region: str, stores_current: num, lfl_stores: num, current_revenue: num,
        revenue_growth: numOrNull, lfl_revenue_growth: numOrNull, basket_growth: numOrNull,
        current_avg_basket_value: numOrNull,
      }),
      categories: tableOf({
        prod_code_30: str, revenue_growth: numOrNull, current_share: numOrNull,
        contribution_to_growth_pp: numOrNull,
      }),
      mix: tableOf({ store_region: str, prod_code_30: str, mix_index: numOrNull }),
    }),
  ),
  weekly: tableOf({
    week_idx: num, week_start: str, store_region: str, store_format: str, revenue: num, baskets: num,
    stores: num,
  }),
  trading: tableOf({ store_format: str, shop_weekday: num, shop_hour: num, revenue_share_of_format: numOrNull }),
  missions: tableOf({ store_format: str, basket_dominant_mission: str, basket_type: str, revenue: num }),
});

export const storesSchema = z.object({
  comparisons: z.record(
    str,
    tableOf({
      store_code: str, store_region: str, store_format: str, lifecycle: str, is_lfl: z.boolean(),
      current_revenue: numOrNull, revenue_growth: numOrNull, basket_growth: numOrNull,
      current_avg_basket_value: numOrNull, revenue_index_vs_format: numOrNull,
      lfl_growth_zscore: numOrNull,
    }),
  ),
});

export const forecastsSchema = z.object({
  runs: z.record(
    str,
    z.object({
      leaderboard: tableOf({ model: str, wape: num, bias: num, mase_mean: numOrNull, series: numOrNull }),
      levels: tableOf({ model: str, wape: num, level: str }),
      horizon: tableOf({ model: str, horizon_bucket: str, wape: num, bias: num }),
      format: tableOf({ model: str, store_format: str, wape: num, bias: num }),
      origin: tableOf({ model: str, origin: num, wape: num, bias: num }),
      vs_baseline: tableOf({
        model: str, baseline: str, improvement: num, ci_low: num, ci_high: num, win_rate: num,
        distinguishable: z.boolean(),
      }),
      network: tableOf({ model: str, origin: num, week_idx: num, week_start: str, actual: num, forecast: num }),
      store_ranks: tableOf({ origin: num, model: str, store_code: str, wape: num, bias: numOrNull }),
    }),
  ),
});

const riskStores = tableOf({
  store_code: str, store_region: str, store_format: str, target: num, forecast: num,
  forecast_shortfall: num, relative_gap: numOrNull, p_shortfall: numOrNull,
  revenue_at_risk: numOrNull, actual: num, realised_miss: z.boolean(),
});

const classifierGrain = z.union([
  z.object({ skipped: str }),
  z.record(str, z.object({ metrics: z.record(str, numOrNull), verdict: str })),
]);

export const riskSchema = z.object({
  targets: z.record(
    str,
    z.object({
      origins: z.record(
        str,
        z.object({
          models: z.record(
            str,
            z.object({
              headline: z.object({
                stores: num, forecast_below_target: num, revenue_at_risk: numOrNull,
                missed_in_hindsight: numOrNull,
              }),
              stores: riskStores,
            }),
          ),
        }),
      ),
    }),
  ),
  ranking: tableOf({
    model: str, score: str, target_def: str, k_fraction: num, origins: num, base_rate: num,
    precision: num, recall: numOrNull, lift: numOrNull, capture: numOrNull, grain: str,
    model_label: str, score_label: str,
  }),
  classifier: z.record(str, classifierGrain),
  recommendations: tableOf({
    model: str, origin: num, target_def: str, rank: num, store_code: str, store_region: str,
    store_format: str, forecast_gap: numOrNull, p_shortfall: numOrNull, dominant_driver: z.string().nullable(),
    evidence: str,
  }).nullable(),
});

export const customersSchema = z.object({
  segments: tableOf({
    rfm_segment: str, customers: num, customer_share: num, revenue: num, revenue_share: num,
    avg_baskets: numOrNull, avg_revenue: numOrNull, avg_recency_weeks: numOrNull,
  }),
  retention: tableOf({
    cohort_period: num, periods_since_first: num, retention_rate: numOrNull, cohort_customers: num,
    is_baseline_cohort: z.boolean(),
  }),
  coverage: z.object({ revenue_share: num, basket_share: num }),
});

export const storeFileSchema = z.object({
  profile: z.object({
    store_code: str, store_region: str, store_format: str, lifecycle: str,
    first_week_idx: num, last_week_idx: num, weeks_active: num,
  }),
  weekly: tableOf({ week_idx: num, week_start: str, revenue: num, baskets: num, units: num }),
  scorecard: tableOf({
    comparison: str, is_lfl: z.boolean(), current_revenue: numOrNull, base_revenue: numOrNull,
    revenue_growth: numOrNull, basket_growth: numOrNull, current_avg_basket_value: numOrNull,
    current_units_per_basket: numOrNull, current_loyalty_share: numOrNull,
    revenue_index_vs_format: numOrNull, revenue_rank_in_region: numOrNull,
    trading_stores_in_region: numOrNull,
  }),
  drivers: tableOf({
    comparison: str, base_revenue: numOrNull, current_revenue: numOrNull, trading_weeks_effect: numOrNull,
    traffic_effect: numOrNull, basket_size_effect: numOrNull, price_mix_effect: numOrNull,
    new_store_effect: numOrNull, closed_store_effect: numOrNull,
  }),
  forecasts: tableOf({ run: str, model: str, origin: num, week_idx: num, week_start: str, actual: num, forecast: num }),
  risk: tableOf({
    model: str, origin: num, target_def: str, target: num, forecast: num, forecast_shortfall: num,
    relative_gap: numOrNull, p_shortfall: numOrNull, realised_miss: z.boolean(),
  }),
});

export const PAGE_FILES = {
  overview: { file: "overview.json", schema: overviewSchema },
  stores: { file: "stores.json", schema: storesSchema },
  forecasts: { file: "forecasts.json", schema: forecastsSchema },
  risk: { file: "risk.json", schema: riskSchema },
  customers: { file: "customers.json", schema: customersSchema },
} as const;

export type PageName = keyof typeof PAGE_FILES;
export type Manifest = z.infer<typeof manifestSchema>;
export type Overview = z.infer<typeof overviewSchema>;
export type StoresPage = z.infer<typeof storesSchema>;
export type Forecasts = z.infer<typeof forecastsSchema>;
export type Risk = z.infer<typeof riskSchema>;
export type Customers = z.infer<typeof customersSchema>;
export type StoreFile = z.infer<typeof storeFileSchema>;
