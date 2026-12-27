# Iowa liquor sales rebuild: design

Status: approved in brainstorming on 2026-12-17. Updated 2026-12-18 with the Phase 1 decisions and
the facts from running all seven years through the real Iowa Data Hub.

## 1. Goal

Rebuild DemandPulse on real, recent data. The dunnhumby *Let's Get Sort-of-Real* dataset (synthetic,
2006–2008) is replaced by the State of Iowa's open **Iowa Liquor Sales** data for 2020 onward, refreshed
automatically every month, and the live site at https://demandpulse-rosy.vercel.app/ shows it.

### Decisions already made

| Topic | Decision |
|---|---|
| Dataset | Iowa Liquor Sales (Iowa Department of Revenue, via the Iowa Data Hub), 2020 to the latest published month |
| dunnhumby | Replaced: code, marts, models, docs and reports leave `main`; the last dunnhumby state is tagged `dunnhumby-final` |
| New analyses | Pricing and mix, Vendors and brands, Categories and items, Counties map (Customers is removed) |
| Refresh | A scheduled monthly GitHub Actions job pulls new data and republishes |
| Models | Fast set only: seasonal naive, trailing mean, damped ETS, Holt-Winters, LightGBM global |
| Pipeline shape | Keep the lake: Bronze (raw zips in S3), Silver (typed Parquet), Gold (DuckDB marts) |
| Where it runs | In the cloud only: pipeline runs happen in GitHub Actions and read and write S3; no real data is downloaded, built or stored on a laptop. Local work is code and tests on small fixtures |
| Delivery | Six ordered phases, each its own branch and PR |

## 2. The data (verified 2026-12-17)

- One dataset per year on the Iowa Data Hub: 2020 = 1257, 2021 = 1258, 2022 = 1259, 2023 = 1260,
  2024 = 1261, 2025 = 1262, 2026 = 1263. Bulk download only, as a zip of CSV parts:
  `https://idh-be.iowa.gov/api/v1/datasets/{id}/rows.csv` (also `rows.json`, `columns.json`).
  The server sends no length, no ETag and ignores Range requests, so a file can only be read whole.
- The 2026 zip was 494,914,197 bytes; roughly 2–3 million rows per year.
- Columns: `invoice_id, ordered_on, store_no, store_name, store_address, store_city, store_zip_code,
  county_fips_code, county_name, category_code, category_name, vendor_number, vendor_name, item_no,
  im_desc, pack, bottle_volume_ml, state_bottle_cost, state_bottle_retail, sales_bottles, sales_dollars,
  sales_liters, sales_gallons`.
- What a row is: one item line on an order a licensed store placed with the state, which is the
  wholesaler. `state_bottle_retail` is the state's price to stores, a fixed markup over its cost
  (1.46 to 1.63 in 2026), not the consumer shelf price. There are no shoppers, baskets or
  loyalty data, and no consumer prices.
- `invoice_id` repeats on every line of an invoice.

Verified in Phase 1 by running every year (2020–2026) through the pipeline on 2026-12-18:
- Rows per year 2.24M–2.64M, 17,766,419 in all; each year's row count equals the Hub's `numRows`.
  Sales to licensed stores $2.95B in all (2026 through November).
- Every CSV part in a year shares the same 23-column header. Licence CC BY 4.0 (attribution required).
  The Hub returns 403 to clients without a User-Agent.
- `invoice_id` + `item_no` is not unique (2026 has 2,764 repeats), and some lines are fully identical
  (7 in 2025, 22 in 2026). Lines are kept; the row key is `invoice_id` + `line_no`, the line's position
  in the year's file.
- Returns are negative bottles and dollars (none in 2020–2021, 1,083 to 3,678 a year since).
- `state_bottle_cost` and `state_bottle_retail` are empty for all of 2020–2024 and about half of 2025.
  The state price per bottle is then derived as sales ÷ bottles.
- A few derived per-bottle prices are extreme (up to $37,483 in 2023); check them before price tiers.
- 0.01–0.12% of rows lack a county; no store sits in two counties once missing counties are ignored.
- `store_no` appears both plain and zero-padded (`2130`, `010884`); `sales_dollars` never has more than
  two decimals.

## 3. Phases

0. **Archive.** Tag the current `main` as `dunnhumby-final`. Ignore all of `data/` in Git and make the
   hygiene check reject any tracked file under it (local exports, real data included). The live site keeps
   its current data until Phase 4 switches it.
1. **Ingest** (Bronze, Silver, quality). Removes the dunnhumby ingest.
2. **Gold marts** and the Iowa-shaped synthetic generator. Removes basket and customer marts.
3. **Forecasting and risk** on Iowa. Removes NeuralProphet, Greykite and the isolated environment.
4. **Site**: export schema 2, new pages, Iowa credit; production switches to Iowa in one step.
5. **Monthly automation**.
6. **Docs**: README, architecture, dashboard, regenerated reports, CLAUDE.md data facts, Tableau handoff.

Each phase leaves `main` green: ruff, format, hygiene, pytest with the 90% coverage gate, and the web
job. The offline demo keeps working in every phase.

## 4. Phase 1: ingest

**Registry.** `config/sources.yaml` lists each year with its dataset ID and URL. A new year's dataset ID
is added to the registry when Iowa publishes it (checked at each run; a missing entry for the current
year fails the run with a clear message).

**Bronze.** Stream each year's zip from Iowa into an S3 multipart upload while hashing it; nothing is
written to the local disk. Each download gets its own key, `bronze/iowa/{year}/fetched={UTC time}.zip`;
it is checked (a readable zip, not fewer rows than before) and only then does the year's manifest
(dataset ID, Iowa's row count and coverage end date, byte count, SHA-256, fetch time, zip key) switch to
it, so a bad download never replaces a good one. A year is downloaded when it has no manifest, when
Iowa's row count or coverage end date differs from the manifest, or on `--full-refresh`. This catches a
revision to any year and skips unchanged years without downloading them; Iowa's `lastUpdated` moves
every month for every year, so it is not used. Truncated and failed downloads are retried.

**Silver.** Read the CSV members from the Bronze object with the existing range-reading zip code (S3
supports Range). Write Parquet to `silver/iowa/year=YYYY/month=MM/`. Columns:

| Column | Type | From |
|---|---|---|
| `ordered_on` | date | `ordered_on` |
| `week_start` | date | Monday of the ISO week of `ordered_on` |
| `invoice_id`, `item_no` | string | as named |
| `line_no` | int | position in the year's file, 1-based across all parts |
| `store_no` | int | `store_no` |
| `store_name`, `city`, `zip` | string | `store_name`, `store_city`, `store_zip_code` |
| `county_fips` | string (5 digits) | `county_fips_code` |
| `county_name` | string | `county_name` |
| `category_code`, `category_name` | string | as named |
| `vendor_no`, `vendor_name` | string | `vendor_number`, `vendor_name` |
| `item_desc` | string | `im_desc` |
| `pack` | int | `pack` |
| `bottle_ml` | int | `bottle_volume_ml` |
| `state_cost` | float, nullable | `state_bottle_cost` |
| `state_price` | float | `state_bottle_retail`, or `sales_dollars / sales_bottles` when retail is empty |
| `bottles` | int (signed) | `sales_bottles` |
| `sales_usd` | decimal(14,2) | `sales_dollars` (exact cents; cast to float where models need it) |
| `liters` | float | `sales_liters` |
| `price_per_liter` | float | `state_price / (bottle_ml / 1000)` |

Names are trimmed and upper-cased consistently. Dimensions keep the latest name per code.

**Quality checks** (any failure stops the run and the monthly publish):
- Silver's row count equals Iowa's `numRows` recorded at download, and Silver was built from the
  current Bronze zip;
- every `ordered_on` falls inside the file's year; required fields are present; prices are finite;
  at most 1% of rows lack a county or a category;
- the year's row count and dollar total never fall below the previous build's (truncation guard);
- warnings only, reported and kept: fully identical lines, a store listed under two counties, returns;
- the existing `--allow-known-issue` flag accepts a documented, registry-listed defect.

A Silver rebuild deletes the year's manifest first and writes it last, so readers (Gold) take a year's
files from its manifest, never from a directory listing.

**Scale.** 17.8 million rows for 2020–2026. Each year is processed on its own; measured peak memory is
1.5–2.4 GB per year, within the 7 GB GitHub runner where all real runs happen.

## 5. Phase 2: Gold marts

Built in DuckDB from Silver.

**Dimensions.** `dim_store` (county, first and last trading week, lifecycle: open throughout, opened,
closed; size band: small, medium, large, extra-large by quartile of the last 52 weeks' sales),
`dim_item`, `dim_vendor`, `dim_week`, `dim_category` (code to family: vodka, whiskey, tequila, rum, gin,
brandy, liqueur, ready-to-drink, other; from code prefixes if they encode families, else a small mapping
table checked in Phase 2), `dim_county` (99 counties with population from the Census Bureau's county
estimates, fetched once to S3 under `reference/`).

**Marts.**

| Mart | Grain | Used by |
|---|---|---|
| `store_week` | store × week: sales, liters, bottles, invoices | Overview, Stores, forecasting |
| `store_category_week` | store × family × week | Categories, store drawer |
| `county_week` | county × week, plus sales per person | Counties map |
| `vendor_week` | vendor × week | Vendors and brands |
| `item_month` | item × month | top items |
| `price_tier_week` | tier × family × week (liters, sales) | Pricing and mix |
| `store_scorecard` | store × comparison window | Stores, Compare |
| `revenue_bridge` | comparison window: volume, price, mix parts | Overview waterfall |

**Definitions.**
- Sales: what stores paid the state, in dollars. The site calls it "sales to licensed stores".
- Price tiers, by the state's price per 750 ml equivalent: value under $15, standard $15–30, premium
  $30–50, super-premium over $50. Premiumisation: share of liters in premium and super-premium.
- Vendor concentration: top-5 share and HHI (0–10,000). Risers and fallers: last 52 weeks against the
  previous 52, among vendors above a minimum sales threshold.
- Revenue bridge between two windows: volume effect (liters), price effect (price per liter within
  family), mix effect (family shares); the three parts sum to the total change.

**Gold checks**, rewritten: store-week totals equal Silver, one county per store, tier shares sum to 1,
bridge parts sum to the total change, `store_week` has a row for every week of a store's trading life (zero sales when it placed no order,
since many stores order every one or two weeks), and the existing
check style (named checks with a pass/fail report).

**Synthetic generator** rewritten to Iowa-shaped data: invented stores spread over real county codes,
categories, vendors and items with prices, seasonality and holiday peaks. `demandpulse demo` and CI keep
running with no network.

**Removed:** `fct_basket`, basket and customer marts, dunnhumby dimensions.

**Decisions (2026-12-27).** Iowa Gold is built beside the dunnhumby warehouse, under `gold/iowa/`,
by `demandpulse iowa-gold build` in the same workflow as the ingest; the dunnhumby marts listed
under "Removed" go in Phase 4, once the site no longer reads them. Comparison windows: `last_13w`
and `last_52w` (against the same weeks 364 days earlier) and each calendar year against the one
before, when both are fully published; calendar comparisons use daily dates, so they equal Silver's
yearly totals. Only full Monday–Sunday weeks enter the weekly marts. A store with no order in its
first or last 8 weeks of the data counts as opened or closed; a store with no sales in the last 52
weeks has size band `inactive`. Vendor concentration and risers and fallers are computed from
`vendor_week` when the site export is built (Phase 4). Census estimates, vintage 2025, give county
population; weeks after 2025 use the 2025 estimate. Lifecycle also has "opened and closed" (a store
that opened and closed within the data); size band also has "inactive" (no sales in the last 52
weeks). Price tiers are half-open: exactly $15 is standard, exactly $30 premium and exactly $50
super-premium. Gold also rebuilds when its own code changes: a hash of every file of the
iowa_gold package (code and SQL) is part of the "unchanged" check.

## 6. Phase 3: forecasting and risk

- Target: weekly `sales_usd` at three levels: all of Iowa, county, store. Horizons 1–13 weeks.
- Segments: county replaces region; size band replaces store format.
- Models: seasonal naive and trailing mean (baselines), damped ETS, Holt-Winters, LightGBM global with
  week-of-year, US holiday and pre-holiday features (Thanksgiving, Christmas, New Year).
- Backtest: six rolling origins across 2024–2026, identical for every model; training data from 2020;
  the newest week counts only once complete. Metrics: WAPE and improvement over seasonal naive, by level,
  horizon and size band.
- Stated limits: store-week orders are lumpy (many stores order every one or two weeks), so store-level
  accuracy is weaker than county or state; these are state orders, not shelf sales; 2020–2021 include
  COVID-era shifts, so headline results come from the recent origins.
- Risk keeps its structure: forecast probability of finishing the next window below target, required
  uplift, a classifier checked against the realised miss, ranking quality, recommendations and the
  scenario planner. Target: the same window last year adjusted by the state-wide trend, shown on the page
  and editable in the planner.
- Runtime: about 2,000 stores × 360 weeks. Measured in Phase 3; if the monthly run exceeds 45 minutes,
  the monthly job runs fewer origins and the full backtest stays a manual run.
- Removed: NeuralProphet, Greykite, `envs/`, the isolated-model runner.

## 7. Phase 4: site

**Pages** (sidebar order): Overview; Stores; Forecast accuracy; Revenue risk; Pricing and mix; Vendors
and brands; Categories and items; Counties map; Compare stores; Methodology. Customers is removed.

- Overview: KPIs (sales, liters, average price per liter, stores trading, like-for-like growth), weekly
  sales, the volume/price/mix waterfall, growth by county and by family.
- Stores: scorecard; the drawer adds the store's family mix and tier mix.
- Pricing and mix: price per liter over time, tier shares, premiumisation by family and county.
- Vendors and brands: share, top-5 share and HHI, risers and fallers, a vendor detail panel.
- Categories and items: family mix over time, top items, bottle-size mix.
- Counties map: a choropleth of sales, growth or sales per person, hover card, table toggle, click to
  filter the Stores page by county.

**Filters.** County (searchable) and size band replace region and format. URL state, command palette,
CSV downloads and the guided story carry over; story steps are rewritten for Iowa.

**Map.** The export turns Census cartographic boundary outlines (public domain) into ready SVG paths;
the browser draws them with no map library. The map page is a lazy route; the entry JavaScript budget
stays 250,000 bytes gzip.

**Credit and freshness.** With real data every page shows "Source: Iowa Department of Revenue, Iowa
Liquor Sales, via the Iowa Data Hub" with the licence wording confirmed in Phase 1, and the top bar shows
"Data through <last complete week>". Demo builds keep the DEMO DATA badge. The dunnhumby badge, credit
and wording are removed.

**Data contract.** Same columnar JSON; `schema_version` becomes 2 and the site rejects other versions.
The `SITE_DATA` switch, the S3 `web/` prefix and the deploy guard stay. At the switch-over the Iowa export
replaces the dunnhumby export in S3; old Vercel deployments holding dunnhumby data are then deleted.

**Tests.** Unit tests for each new page and chart; Playwright and axe on demo data at 390, 820, 1440 and
1920 px in both themes, including the new pages; the bundle budget.

## 8. Phase 5: monthly automation

- Workflow `refresh-data.yml`: on the 10th of each month at 14:00 UTC, and on manual dispatch (input:
  full refresh).
- Steps: ingest (every year whose row count or coverage date changed, and any missing year); Silver and
  quality; Gold and checks; forecasts (production plus the capped backtest); risk; web export; export
  guard (schema 2, `synthetic: false`, every file present, store-file count); promote; start "Deploy web".
- No new data: if ingest downloaded no year, the job ends successfully with "no new data" and publishes
  nothing.
- Brought forward (decided 2026-12-18, since no real data is processed locally): a manually started
  ingest workflow with the same OIDC role runs Bronze, Silver and quality in GitHub Actions from the end
  of Phase 1, and later phases add their steps to it until it becomes `refresh-data.yml`.
- All or nothing: outputs go to `runs/{run_id}/` first; only after every check passes is the export
  copied to `web/` and the deploy started. On any failure nothing is promoted, the site keeps its last
  good version, and GitHub emails the owner.
- Access: a second OIDC role `demandpulse-github-pipeline`, trusted only for
  `repo:nishanth3112@104993734/DemandPulse@1427618753:ref:refs/heads/main` (this repo uses GitHub's
  immutable subject), allowed to read and write only `bronze/iowa/`, `silver/iowa/`, `gold/`,
  `forecast/`, `risk/`, `reference/`, `runs/` and `web/` in the project bucket. One new secret,
  `AWS_PIPELINE_ROLE_ARN`. No stored AWS keys.
- Limits: 120-minute timeout, one run at a time (concurrency group).
- Cost: about 4–5 GB in S3 (roughly $0.10 a month); Actions minutes are free for a public repo and
  within the free monthly allowance for a private one.

## 9. Phase 6: docs

README (Iowa, live link, data through), `docs/architecture.md`, `docs/dashboard.md`, Methodology content,
forecast and risk reports regenerated from real Iowa runs, CLAUDE.md data facts rewritten for Iowa, and
the Tableau handoff rewritten against the Iowa marts.

## 10. Honesty rules for the new data

- Say "sales to licensed stores" or "orders", never consumer spending or shelf prices.
- No margin claims: the state's markup is fixed, and store margins are not in the data.
- Separate observed figures, backtest results and scenarios, as today.
- State the data-through date everywhere numbers appear.

## 11. Out of scope

Consumer prices, store margins, other states, beer and wine (not in this dataset), real-time (sub-monthly)
updates, and keeping dunnhumby runnable.
