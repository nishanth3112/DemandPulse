# Tableau workbook: build handoff

A brief for the collaborator building the DemandPulse Tableau workbook. It says what to build, where
the data comes from, how each sheet is put together, which numbers each sheet must reproduce, and
how to hand the work back. [tableau.md](tableau.md) is the file reference (every CSV, its grain and
keys); this document is the build plan. Column names, row counts and check values below were read
from the exported files. The Tableau steps themselves have not been tried in Tableau, so if a recipe
does not work as written, use whatever reproduces the check values and note what you changed.

Owner of the project and the data: Nishanth. Ask him about anything this document does not settle.

## 1. Ground rules (read these first)

1. **Nothing goes public yet.** Whether dunnhumby allows publishing results from this dataset is not
   confirmed. Until Nishanth confirms it in writing:
   - never use "Save to Tableau Public", Tableau Cloud or any other public upload;
   - save the workbook only as a local `.twbx` file;
   - keep screenshots private (send them to Nishanth; do not commit them).
2. **Never commit a workbook or its data.** `.twb`, `.twbx`, `.hyper`, `.tds`, `.tdsx` and the
   exported CSVs stay out of Git. A `.twbx` embeds the data. `.gitignore` and the repo's hygiene
   check both block the workbook file types; the CSVs are safe as long as they stay in the
   gitignored `data/` folder.
3. **Do not pass the data on.** The CSVs and the snapshot come from Nishanth for this project only.
   Do not forward them or put them in a shared link others can open. Delete your copy when the work
   is done, unless Nishanth says otherwise.
4. **Revenue has no currency.** It is the dataset's `spend`. Never format it as currency and never
   add a `$`. Write "66.74M", not "$66.74M".
5. **Label what is not a measurement.** Forecasts are historical backtests, revenue targets are
   hypothetical, and "missed target" is known only in hindsight. Each dashboard below lists the
   notes that must appear on it. Do not drop them to save space.

## 2. What you deliver

| Deliverable | Detail |
|---|---|
| One workbook, `DemandPulse.twbx` | Four dashboards: Forecast performance, Revenue overview, Revenue risk, Customers (section 6) |
| Four screenshots | PNG, one per dashboard, each under 1 MB (section 9) |
| Check sheet | Section 8 filled in: the value you got for every check |
| Build notes | A few lines on anything you did differently from this plan, and why |

Send all four privately to Nishanth. Section 9 covers the pull request, which comes later.

## 3. Setup

You need Tableau Desktop Public Edition (free), Git and [uv](https://docs.astral.sh/uv/). You do
not need AWS access.

```bash
git clone https://github.com/nishanth3112/DemandPulse.git
cd DemandPulse
uv sync --locked
```

**Get the data from Nishanth.** He sends you the dashboard snapshot folder `data/app/` (36 files,
about 5 MB) through a private channel. Put it at `DemandPulse/data/app/`, then:

```bash
uv run demandpulse tableau export          # writes data/tableau/: 23 CSVs, about 40 MB
# optional: the web dashboard on the same data (demo data shown; use data/app for the real data)
uv run demandpulse web export --snapshot data/demo/app --out web/public/data && cd web && npm run dev
```

`data/` is gitignored, so nothing you put there can be committed by accident. Keep the web
dashboard open while you build. It shows the same numbers, so you can compare any sheet with the matching
page.

## 4. The data in five minutes

The source is about 307M synthetic retail basket lines: 761 stores, 12 regions, 4 store formats and
117 weeks (the first starts 2006-04-10, the last 2008-06-30). The CSVs are small aggregates; no basket,
customer or product rows leave the pipeline.

| Concept | What it means | Where it shows |
|---|---|---|
| `week_idx` | Week number 1-117. Use it, or `week_start` (a date), for time axes | most facts, `dim_date` |
| `shop_week` | Fiscal week as `YYYYWW` (for example `200615`). An integer, not a date | `fact_basket_mix`, `dim_date` |
| Comparison | Which two periods are compared (table below) | overview and store facts |
| Run | `main` (forecast origins 78, 91, 104) or `robustness` (origins 85, 98) | forecast facts |
| Origin | The last week of history a forecast was made from. It forecasts the next 13 weeks | forecast and risk facts |
| Model | Forecasting method (table below) | forecast and risk facts |
| Target | Hypothetical revenue target for the risk pages: `flat_yoy` or `trailing_growth` | risk facts |
| Category | Product hierarchy level 30, codes such as `G00004`. The data has no product names | category facts |

Comparisons (`dim_comparison`). The web dashboard defaults to the first, so use it as your default:

| `comparison` | Label | Current weeks | Base weeks |
|---|---|---|---|
| `window_vs_year_ago` | Last 13 weeks vs the same weeks a year earlier | 105-117 | 53-65 |
| `window_vs_prior` | Last 13 weeks vs the previous 13 weeks | 105-117 | 92-104 |
| `year_vs_prior_year` | Last 52 weeks vs the 52 weeks before | 66-117 | 14-65 |

Models and their colours. Use these on every sheet, so a model never changes colour between
dashboards. They are the web dashboard's colours (light theme, from `web/src/styles/globals.css` and `web/src/components/charts/models.ts`).

| `model` | `model_label` | Colour | In accuracy tables | In weekly forecast tables | In risk tables |
|---|---|---|---|---|---|
| `ensemble` | Ensemble | `#0F766E` | yes | yes | yes (the risk model) |
| `ensemble_baselines` | Ensemble (baselines only) | `#22D3EE` | yes | no | no |
| `lightgbm` | LightGBM | `#6366F1` | yes | yes | yes |
| `lightgbm_v2` | LightGBM v2 | `#A78BFA` | yes | no | no |
| `seasonal_naive` | Seasonal naive | `#F59E0B` | yes | yes | yes |
| `trailing_mean_13` | 13-week trailing mean | `#EC4899` | yes | yes | yes |
| `own_trend` | Own-trend baseline | `#667085` | no | no | yes |
| `random` | Random | `#667085` | no | no | ranking only |

Colour all actual (observed) values `#0B1220`.

## 5. Workbook standards

- **Size.** Every dashboard fixed at 1400 x 900, light background `#F6F7F9`, worksheets on white.
- **Palette.** Teal `#0F766E` for the measure of interest, slate `#667085` for context, green
  `#047857` and rose `#BE123C` only where up or down carries meaning. Diverging colours run
  rose, then near-white `#F8FAFC`, then teal. Never use colour as the only signal: label values.
- **Numbers.** Revenue: Number (Custom), display units Millions (M), 2 decimals, no prefix. Rates and
  growth: Percentage, 1 decimal (every rate in the CSVs is a fraction, so 0.178 shows as 17.8%).
  Counts: Number with thousands separators.
- **Titles.** Each sheet title says what the chart shows ("Forecast error by model, 13-week
  horizon"). Do not write conclusions into titles.
- **Sheet names.** Prefix sheets with their dashboard: `F1 Headline`, `O3 Revenue bridge`, `R2
  Recommendations`, `C1 Segments`. That keeps the sheet tabs readable.
- **Controls.** Put parameters and filters at the top right of each dashboard. Apply shared filters
  (run, comparison, target) to every sheet that uses that data source.
- **Notes.** A small text box at the bottom of each dashboard holds that dashboard's required notes
  (section 6), in plain sentences.
- **Data sources.** Use one data source per dashboard, with Tableau relationships on the keys shown
  in [tableau.md](tableau.md). Bring in `dim_store`, `dim_date` or `dim_model` only when a sheet
  needs a field from them.

## 6. Dashboards

### Dashboard 1: Forecast performance

How accurate each forecasting method was, when tested on history it had not seen.

```
+--------------------------------------------------------------+
| Headline: best model WAPE | cut vs seasonal naive | [Run v]   |
+------------------------------+-------------------------------+
| F2 Leaderboard (bars)        | F3 Accuracy by level          |
+------------------------------+-------------------------------+
| F4 By horizon | F5 By format | F6 Improvement vs baseline    |
+---------------+--------------+-------------------------------+
| F7 Network forecast vs actual (small multiples by origin)    |
+--------------------------------------------------------------+
| Notes                                                        |
+--------------------------------------------------------------+
```

Data: `fact_forecast_accuracy`, `fact_forecast_vs_baseline`, `fact_forecast_network_week`,
`fact_forecast_store_week`, `dim_model`. Parameter **Run** (`main`, `robustness`), default `main`.

| Sheet | Build |
|---|---|
| F1 Headline | `fact_forecast_accuracy` with `slice` = `level`, `slice_value` = `Series (store x category)`, `run` = Run. Show the lowest `wape` and its model, and the cut versus Seasonal naive as `1 - wape / wape(Seasonal naive)`. |
| F2 Leaderboard | Same filters. Bars of `wape` by `model_label`, sorted ascending, coloured by model. Add `bias` and `mase_mean` as labels or tooltip. |
| F3 Accuracy by level | `slice` = `level`. Columns `slice_value` in the order Series, Store, Category, Network; rows `wape`; colour by model. Forecasts summed to stores, categories and the network have smaller errors, which is the point of this sheet. |
| F4 By horizon | `slice` = `horizon`; `slice_value` is `weeks 1-4`, `weeks 5-8`, `weeks 9-13`. Lines or grouped bars of `wape` by model. |
| F5 By format | `slice` = `format`; `slice_value` is the store format (LS, MS, SS, XLS). |
| F6 Improvement vs baseline | `fact_forecast_vs_baseline`, `run` = Run. Bar of `improvement` per `model_label`, error bars from `ci_low` to `ci_high` (a Gantt bar or a reference band works). `win_rate` in the tooltip. |
| F7 Network forecast vs actual | `fact_forecast_network_week`, `run` = Run. Columns `week_start`, rows `forecast` (one line per model) and `MIN(actual)` (one line, colour `#0B1220`). Small multiples by `origin`. Do not start the axis at zero: the differences are a few percent. |
| F8 Store explorer (optional) | `fact_forecast_store_week` with parameters Store, Model, Origin: actual and forecast over the 13 weeks, and store WAPE (section 7) as a label. Put it on its own dashboard tab if Dashboard 1 gets crowded. |

Required notes:
- "Accuracy comes from historical backtests: each model forecast 13 weeks from several past weeks
  (origins) and was scored against what happened."
- "WAPE = total absolute error / total actual revenue. Lower is better."
- "The two ensembles were chosen after seeing these results, so they are not independently validated."

### Dashboard 2: Revenue overview

What happened to revenue, and why.

```
+--------------------------------------------------------------+
| O1 KPI tiles: revenue | LFL growth | baskets | avg basket | [Comparison v] |
+--------------------------------------------------------------+
| O2 Weekly revenue, 13-week moving average                    |
+------------------------------+-------------------------------+
| O3 Revenue bridge (waterfall)| O4 Region LFL growth          |
+------------------------------+-------------------------------+
| O5 Category contribution     | O6 Region x category mix      |
+------------------------------+-------------------------------+
| O7 Trading pattern heatmap   | O8 Basket missions            |
+------------------------------+-------------------------------+
| Notes                                                        |
+--------------------------------------------------------------+
```

Data: `fact_region_benchmark`, `fact_store_week`, `fact_revenue_bridge`, `fact_category_benchmark`,
`fact_region_category_mix`, `fact_trading_pattern`, `fact_basket_mix`, `dim_comparison`.
Parameter **Comparison**, default `window_vs_year_ago`; show `comparison_label` to users.

| Sheet | Build |
|---|---|
| O1 KPI tiles | `fact_region_benchmark`, `store_region` = `ALL` (the whole network), `comparison` = Comparison. Four tiles: `current_revenue` with `revenue_growth`; `lfl_revenue_growth` with `lfl_stores` ("like-for-like: stores trading in both periods"); `current_baskets` with `basket_growth`; `current_avg_basket_value` with its change from `base_avg_basket_value`. |
| O2 Weekly revenue | `fact_store_week`: `SUM(revenue)` by `week_start` (week level, continuous), plus `WINDOW_AVG(SUM([revenue]), -12, 0)` as the 13-week moving average. Region and format filters. Shade the current and base weeks of the chosen comparison if you can. |
| O3 Revenue bridge | `fact_revenue_bridge`, `level` = `region`, `store_region` = `ALL`, `comparison` = Comparison. A waterfall: section 7 has the calculated fields. Steps in `step_order`, totals slate, increases green, decreases rose. Start the axis near the base value, not at zero, or the changes are invisible. |
| O4 Region growth | `fact_region_benchmark`, `store_region` is not `ALL`. Bars of `lfl_revenue_growth` by region, sorted, green or rose by sign, values labelled. |
| O5 Category contribution | `fact_category_benchmark`: `contribution_to_growth_pp` by `prod_code_30`, sorted, top and bottom 10. Tooltip: `revenue_growth`, `current_share`. |
| O6 Region x category mix | `fact_region_category_mix`: rows `store_region`, columns `prod_code_30`, colour `mix_index` diverging, centred at 100 and fixed from 70 to 130 (values run from about 67 to 160, so fix the range). 100 means the region's share equals the national share. |
| O7 Trading pattern | `fact_trading_pattern`, format filter (single value). Rows `shop_weekday` (1-7, 1 = first day of the week), columns `shop_hour` (8-22), colour `revenue_share_of_format`, sequential near-white to teal. |
| O8 Basket missions | `fact_basket_mix`: `SUM(revenue)` by `basket_dominant_mission`, split by `basket_type`. `XX` means unclassified: label it "Unclassified" with an alias, don't drop it. |

Required notes:
- "Like-for-like counts only stores that traded in both periods."
- "Categories are product hierarchy codes; the data has no product names."
- "Price and mix cannot be separated, because the data has no list prices."

### Dashboard 3: Revenue risk

Which stores were likely to miss a revenue target, and how well that ranking worked.

```
+--------------------------------------------------------------+
| [Target v] [Origin v]                                        |
+------------------------------+-------------------------------+
| R1 Stores at risk (top 20)   | R3 How well the ranking works |
+------------------------------+-------------------------------+
| R2 Where to look first (table, origin 104)                   |
+--------------------------------------------------------------+
| R4 Scenarios: gap before and after                           |
+--------------------------------------------------------------+
| Notes                                                        |
+--------------------------------------------------------------+
```

Data: `fact_risk_store_window`, `fact_risk_recommendations`, `fact_risk_ranking`,
`fact_risk_scenarios`, `fact_risk_growth`. Parameters **Target** (`target_def`, show
`target_label`, default `flat_yoy`) and **Origin** (91, 98, 104; default 104).

| Sheet | Build |
|---|---|
| R1 Stores at risk | `fact_risk_store_window`, `model` = `ensemble`, `origin` = Origin, `target_def` = Target. Top 20 stores by `relative_gap` (the gap as a share of target), bars of `forecast_shortfall`; tooltip `p_shortfall`, `target`, `forecast`, `store_region`, `store_format`. Use origins 91, 98 and 104 only: origins 78 and 85 have no `p_shortfall` or `revenue_at_risk`. |
| R2 Where to look first | `fact_risk_recommendations` (ensemble, origin 104, 20 stores per target). Text table: `rank`, `store_code`, `forecast_gap`, `p_shortfall`, `dominant_driver`, `evidence`. Widen the `evidence` column; it is a sentence. |
| R3 Ranking quality | `fact_risk_ranking`, `grain` = `store`, `target_def` = Target, `k_fraction` parameter (0.05, 0.10, 0.20; default 0.10). Bars of `precision` by `model_label`, one colour per model, with `score` filtered to `relative_gap` and `random` (the Random rows have `score` = `random`); the `random` and `own_trend` rows are the baselines. Exclude rows with no `precision` (24 rows). Tooltip: `recall`, `lift`, `capture`, `base_rate`. |
| R4 Scenarios | `fact_risk_scenarios`, `target_def` = Target, `scenario` filter (`traffic_+2%`, `basket_size_+2%`, `price_mix_+1%`, `all_three`). Per store: `gap_before` against `gap_after` (dumbbell, or paired bars); `meets_target` as a mark or label. |

Required notes (this dashboard is the easiest to misread, so all four must be visible):
- "Targets are hypothetical: last year's revenue, held flat or grown by recent network growth. The
  data has no budgets."
- "Every window is historical, so whether a store 'missed' is known only in hindsight."
- "Probabilities rank stores well but are not calibrated chances."
- "Precision is the share of flagged stores that missed. At the top 10%, recall (the share of all
  missing stores that were flagged) is about 15%."

### Dashboard 4: Customers

Who the loyalty-card customers are and how they return. It covers loyalty-card baskets only.

```
+------------------------------+-------------------------------+
| C1 Segments: customers vs revenue share | C2 Segment table   |
+------------------------------+-------------------------------+
| C3 Cohort retention heatmap                                  |
+--------------------------------------------------------------+
| Notes                                                        |
+--------------------------------------------------------------+
```

| Sheet | Build |
|---|---|
| C1 Segments | `fact_rfm_segment`: paired bars of `customer_share` and `revenue_share` per `rfm_segment`, in this order (best to worst): Champions, Loyal, Potential loyalists, New or returning, Needs attention, At risk, Hibernating. Sort manually; alphabetical order is wrong. |
| C2 Segment table | Same table: `customers`, `avg_baskets`, `avg_revenue`, `avg_recency_weeks`. |
| C3 Cohort retention | `fact_customer_cohort`: rows `cohort_period`, columns `periods_since_first`, colour `retention_rate` (sequential). Periods are 4 weeks long. Exclude `period_idx` = 30: it holds one week only (week 117), so its retention looks artificially low. Mark cohort 1 (`is_baseline_cohort`) as the baseline. |

Required notes:
- "Customer views cover loyalty-card baskets only."
- "Cohort 1 mixes new and existing customers, because cohorts can only be tracked from the first
  week of data."

## 7. Calculated fields

Store or network WAPE from weekly rows (`fact_forecast_store_week`, `fact_forecast_network_week`):

```
WAPE = SUM(ABS([actual] - [forecast])) / SUM([actual])
Bias = (SUM([forecast]) - SUM([actual])) / SUM([actual])
```

Over all `main` rows these reproduce the published values: Ensemble 9.8% at store level and 5.8% at
network level. That makes a good first test of your data source.

Revenue bridge waterfall (`fact_revenue_bridge`, filtered to exactly one entity and one comparison;
Columns `step`, sorted by `step_order`; Mark type Gantt Bar):

```
Waterfall step  = IF ATTR([step_kind]) = "total" AND MIN([step_order]) > 1 THEN 0 ELSE SUM([value]) END
Running total   = RUNNING_SUM([Waterfall step])        // Rows; compute using: step
Bar size        = -SUM([value])                        // Size
Bar colour      = IF ATTR([step_kind]) = "total" THEN "Total"
                  ELSEIF SUM([value]) >= 0 THEN "Increase" ELSE "Decrease" END
```

The base bar runs from 0 up to the base total, each change runs from the previous running total, and
the final total comes back to 0. The last running total must equal the current-period revenue
(66.74M for the default comparison). If it doesn't, more than one entity is in the view.

Headline cut versus Seasonal naive (F1), as a FIXED level of detail expression:

```
Seasonal naive WAPE = { FIXED [run], [slice], [slice_value] :
                        MIN(IF [model] = "seasonal_naive" THEN [wape] END) }
Cut vs naive        = 1 - MIN([wape]) / MIN([Seasonal naive WAPE])
```

## 8. Check sheet

A dashboard is done when every number below matches, rounded as shown. All of them are already
published in the repo's docs, so this list reveals nothing new. Defaults: run `main`, comparison
`window_vs_year_ago`, target `flat_yoy`, top 10%.

| # | Sheet | Check | Expected |
|---|---|---|---|
| 1 | F2 | Series WAPE: Ensemble / Ensemble (baselines only) / LightGBM / 13-week trailing mean / Seasonal naive | 17.8% / 18.2% / 19.3% / 20.9% / 21.7% |
| 2 | F3 | Store level: Ensemble / Seasonal naive | 9.8% / 10.6% |
| 3 | F3 | Network level: Seasonal naive (best) / Ensemble | 3.7% / 5.8% |
| 4 | O1 | Current revenue / base revenue | 66.74M / 67.50M |
| 5 | O1 | Revenue growth / like-for-like growth / like-for-like stores | -1.1% / -1.2% / 756 |
| 6 | O1 | Basket growth / average basket | -0.2% / 12.52 |
| 7 | O3 | Basket size / traffic / price and mix / trading weeks / new stores | -1.26M / -0.19M / +0.53M / +0.12M / +0.04M |
| 8 | O4 | Every region below zero; highest and lowest | E01 -0.05%, E03 -2.07% |
| 9 | R3 | Precision, Ensemble, gap as share of target / own-trend / random | 96.1% / 85.1% / 65.0% |
| 10 | R3 | Same with target `trailing_growth` | 91.7% / 74.1% / 53.9% |
| 11 | C1 | Champions: share of customers / share of revenue | 24.7% / 60.7% |
| 12 | O2 | `SUM(revenue)` over all of `fact_store_week` | 589,726,919.69 |

If a check is off, the usual causes are a missing filter (two runs, three comparisons or the `ALL`
region summed together), `SUM` on a rate (see section 10), or a percentage format applied to a
value that is already a percentage point.

## 9. Hand back, then the pull request

**Now:**
1. Export each dashboard as an image (Dashboard > Export Image) at its fixed size. Name the files
   `forecast-performance.png`, `revenue-overview.png`, `revenue-risk.png`, `customers.png`. Keep each
   under 1 MB (`ls -lh`), because the repo's hygiene check rejects larger files. Save as PNG; if one
   is too big, trim the empty space rather than lower the resolution.
2. Send Nishanth the `.twbx`, the four PNGs, the filled check sheet and your build notes, privately.

**Later, only after Nishanth confirms the data terms allow it,** open a pull request with the
screenshots:

```bash
git switch main && git pull
git switch -c docs/tableau-screenshots
mkdir -p docs/images/tableau
cp ~/path/to/*.png docs/images/tableau/
# add a "Tableau dashboards" section to README.md that embeds the four images
git add docs/images/tableau/*.png README.md
git commit -m "docs: add Tableau dashboard screenshots"
uv run ruff check . && uv run ruff format --check . && uv run python -m demandpulse.hygiene && uv run pytest
git push -u origin docs/tableau-screenshots
```

Open the PR against `main`. CI must be green, and Nishanth reviews and merges it. `main` is
protected, so nothing reaches it without a PR. Before staging, run `git status` and make sure no
`.twbx` or `.csv` is listed.

## 10. Gotchas

- **Rates are pre-computed; never `SUM` them.** `wape`, `bias`, `precision`, `revenue_growth`,
  `mix_index`, `retention_rate` and every `*_share` are already rates. Use `MIN` or `AVG` with
  filters that leave one row per mark. A summed rate is the most likely wrong number.
- **`fact_forecast_accuracy` stacks four tables.** Always filter `slice` first, then `run`. The
  `rmse`, `mase_mean`, `mase_median` and `series` columns are filled only at the series level and
  in the origin slice.
- **Two models are missing from the weekly tables.** `ensemble_baselines` and `lightgbm_v2` appear
  only in the accuracy tables, not in `fact_forecast_network_week` or `fact_forecast_store_week`.
- **`actual` repeats on every model row** in the weekly forecast tables. Plot it as `MIN(actual)`
  with no model on colour, or it draws four times.
- **`ALL` is the network row** in `fact_region_benchmark`. Use it for the KPI tiles and exclude it
  from region charts.
- **The bridge mixes region and store rows.** Filter `level` before anything else. Store rows also
  carry `store_region`, so filtering only on region adds up every store in it.
- **Risk origins 78 and 85 have no probabilities.** `p_shortfall` and `revenue_at_risk` are empty
  there, so default to origin 104. The file starts with those empty rows, so Tableau may type both
  columns as text: set them to Number (decimal).
- **Recommendations exist only for the ensemble at origin 104.** Don't wire the Origin parameter to R2.
- **`shop_week` is not a date.** `200615` is fiscal year 2006, week 15. Join `fact_basket_mix` to
  `dim_date` on `shop_week` to get `week_start`.
- **`XX` values in `fact_basket_mix`** mean the basket was not classified. Alias them as
  "Unclassified".
- **The last cohort period is one week long.** Exclude `period_idx` = 30 from the retention heatmap.
- **Tableau may read some numeric codes as measures.** `origin`, `week_idx`, `shop_weekday`,
  `shop_hour`, `cohort_period` and `periods_since_first` are dimensions; convert them to discrete
  dimensions.
