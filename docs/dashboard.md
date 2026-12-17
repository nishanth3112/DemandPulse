# Executive dashboard

A static site in `web/` over the Gold marts, the forecast comparison and the revenue-risk outputs.
Production at https://demandpulse-rosy.vercel.app/ shows the real aggregates, read from a copy in the
private S3 bucket and credited to dunnhumby on every page; pull request previews and CI use the demo
(invented) data.

## Run it

Demo data:

```bash
uv run demandpulse demo --out data/demo
uv run demandpulse web export --snapshot data/demo/app --out web/public/data
cd web && npm ci && npm run dev
```

Real data, locally:

```bash
uv run demandpulse app export                           # lake -> data/app (about 5 MB, once)
uv run demandpulse web export --snapshot data/app --out web/public/data
cd web && npm run dev
```

`DEMANDPULSE_APP_DATA` points the exports at a different snapshot folder (default `data/app`).
Never commit a real-data export: `web/public/data/` is gitignored, and CI and pull request previews
build only the demo data. The dataset's terms for publishing results are unconfirmed.

Refresh the production copy after rebuilding the snapshot (the next deploy of `main` picks it up):

```bash
uv run demandpulse web export --snapshot data/app --out data/web-real
aws s3 sync data/web-real "s3://$DEMANDPULSE_S3_BUCKET/web/" --delete --profile demandpulse
gh workflow run "Deploy web" --ref main
```

The switch and the rollback are in the README under Live site.

## Pages

| Page | What it shows |
|---|---|
| `/` Overview | KPI cards with sparklines (revenue, like-for-like, baskets, average basket, stores trading); weekly revenue with region and format filters and the compared weeks shaded; revenue bridge; region growth; category contribution; region x category heatmap; trading pattern; basket missions. |
| `/stores` | Searchable, sortable store scorecard with region and format filters; a row opens the store drawer. |
| `/forecasts` | Run switch; model leaderboard; accuracy by level, horizon and format; improvement over the baseline; network forecast against actual; store explorer (store, origin, model). |
| `/risk` | Target, origin and model controls with the hypothetical-target and hindsight notes always visible; at-risk stores; where to look first; ranking quality against the random and own-trend baselines; classifier verdict; scenario planner. |
| `/customers` | RFM segments by customer and revenue share, segment table and cohort retention, for loyalty-card baskets only. |
| `/compare` | Two to four stores side by side: KPI table, overlaid weekly trends, forecast error per store. |
| `/methodology` | The pipeline from source zips to the export, how forecasts are scored, and the caveats. |

The comparison window (last 13 weeks against a year earlier, against the previous 13 weeks, or 52
weeks against the prior 52) is chosen in the top bar and applies to the pages that use it.

## Features

- **Command palette** (⌘K / Ctrl+K): jump to pages or stores, switch theme or window, start the story.
- **Filters in the URL:** window, region, format, run, origin, model, target and the selected or
  compared stores are query parameters, so a link reproduces a view and Back undoes a filter.
- **Store drawer:** opens from any store; KPIs against format peers, weekly trend, latest forecast
  against actual, risk status, and shortcuts to add the store to a comparison or open it in forecasts.
- **CSV download** from every table: the rows on screen, with the filters in the file name.
- **Guided story:** six steps through the revenue dip, bridge, regions, forecast accuracy, at-risk
  stores and the scenario planner, with captions filled from the data.
- **Store comparison:** two to four stores on `/compare`, kept in the URL.

## How data gets there

```
snapshot (Parquet)  ->  web export  ->  JSON in web/public/data  ->  zod-validated in the browser
```

Python shapes, React shows. `web_export.py` builds every table with the same view functions the
dashboard used before (`app/views.py`, `risk_views.py`, `forecast_views.py`), reading only the
snapshot, never the lake. The browser filters, sorts and runs the scenario arithmetic, and checks
each file against a zod schema, so a changed export fails loudly. The manifest is written last, so a
folder without one is an unfinished export, and the site says so.

The snapshot holds the Gold dimensions and marts, the forecast comparison tables, network and
per-store forecast against actual by week (store totals only) and every `risk/` output. It never
holds `fct_basket` or `fct_store_category_week`; tests check that, and that the app modules cannot
import `boto3`, `duckdb` or the storage, ingest and warehouse layers.

## Design

- **Midnight analytics:** dark by default, with a light mode. The theme toggle fades colours.
- **Expressive motion:** cards rise in turn, numbers count up, chart lines draw in. All motion is off
  under `prefers-reduced-motion`.
- **Breakpoints:** phone (under 768 px, with stacked cards instead of tables), tablet (an icon rail),
  desktop (full sidebar) and wide screens (content centred at a maximum width).
- Revenue is the dataset's `spend`. It has no currency, cost, margin or promotions, so nothing is
  labelled profit, margin or promotion lift.
- Colour carries meaning only for growth up and down, and values are always labelled as well.

## Tests

- **Vitest:** formatting, scenario arithmetic, URL state with invalid values, CSV building, story
  captions, components and zod parsing of the exported demo JSON.
- **Playwright** at 390, 820, 1440 and 1920 px in dark and light: every page loads without console
  errors or horizontal overflow, and the drawer, palette, story and comparison work.
- **axe** accessibility scan at 1440 px in both themes.
- **Bundle budget:** the entry JavaScript (the entry script and its modulepreloads, gzipped) must stay
  under 250,000 bytes; `npm run check:bundle` fails CI above it. Route chunks (the charts, for
  example) load on top of that and are not counted.
- **Python:** the web export and its contract on the demo snapshot are tested in `tests/`.

## Limitations

- The store explorer shows store-level totals only. Store x category forecasts are not exported, so
  there is no category-level series view. Stores with no revenue in the forecast weeks (closures)
  show undefined error rates, and stores with no forecast rows are not listed.
- The risk page repeats the framing of [revenue-risk.md](revenue-risk.md): targets are hypothetical,
  the windows are historical, "actually missed" is hindsight, the probabilities rank stores but are
  not calibrated chances, and the classifier verdict is computed from the stored Brier scores.
- Store x category risk results appear as backtest evidence only; there is no category-level risk
  table or recommendation list.
- Customer views cover loyalty-card baskets only.
- Store-level revenue-driver splits need a full 13 trading weeks in both windows, so a store that was
  closed for part of the window shows no split.
- The snapshot is a point-in-time copy. Re-run `app export` and `web export` after rebuilding Gold or
  the risk outputs.
- Pull request previews show invented data, which says nothing about the real dataset; production
  shows the real aggregates only while the `SITE_DATA` variable is `real`.
