# DemandPulse

Retail revenue and demand intelligence on the dunnhumby *Let's Get Sort-of-Real* dataset: data engineering, SQL analytics, demand forecasting, revenue-shortfall risk ranking and an executive dashboard.

The dataset is synthetic and historical. Results describe the dataset and historical backtests, not live retail operations or verified financial gains.

## Status

| Phase | Scope | State |
|---|---|---|
| 0 | Repository foundation and CI | merged |
| 1 | Data engineering and quality | merged |
| 2 | SQL analytics and business KPIs | merged |
| 3 | Forecasting and model evaluation | merged |
| 4 | Revenue risk and decision intelligence | merged |
| 5 | Streamlit dashboard | merged, retired |
| 6 | Production hardening and release | merged |
| 7 | React dashboard (`web/`) | merged |

Follow-ups since: a store explorer on the forecast page, light and dark themes, a Tableau CSV
export with a build guide, and the React site (`web/`) that replaced the first dashboard.

## Try it in a few minutes (no AWS, no download)

```bash
uv sync --locked
uv run demandpulse demo --out data/demo         # synthetic data through every stage, with timings
uv run demandpulse web export --snapshot data/demo/app --out web/public/data
cd web && npm ci && npm run dev                 # open the URL it prints
```

`demo` writes invented data with the real Silver schema, builds the Gold marts, runs three
forecasters and their average, scores revenue risk and exports the dashboard snapshot; `web export`
turns that snapshot into the JSON the site reads. The demo takes a few seconds. `uv run demandpulse benchmark` times each stage at several data sizes. The synthetic data
shows the machinery works; it says nothing about the real dataset.

With Docker, the same demo runs in the pipeline image (it holds the CLI only, no dashboard):

```bash
docker build -t demandpulse .
docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD/data:/work" \
  demandpulse demo --out /work/demo-docker
```

## Live site

Live: **https://demandpulse-rosy.vercel.app/**

Production shows aggregates of the real dunnhumby export ("Let's Get Sort-of-Real", itself a
synthetic retail dataset), credited on every page with a "dunnhumby data" badge and a source line.
Pull request previews and CI use the synthetic demo data and show a "Demo data" badge. The real
export lives only in the private S3 bucket; it is never committed. Publishing results from the
dataset is not confirmed by dunnhumby; the site is a non-commercial portfolio project.

The site deploys to Vercel through `.github/workflows/deploy-web.yml`: a push or manual run on
`main` deploys production, and every pull request gets a preview link (not for fork pull requests).
Previews ask for a Vercel login; the production address is public. Production uses the real
export only when the repository variable `SITE_DATA` is `real`; otherwise it builds the demo data.

Owner setup, once:

1. From `web/`, run `npx vercel link`, create a new project and answer `./` for the code directory,
   so the Root Directory stays blank (the workflow runs the Vercel CLI from inside `web/`). Vercel
   detects Vite.
2. Keep Vercel's own Git deployments off: don't connect the repository, or run
   `npx vercel git disconnect` from `web/`, so only the workflow deploys.
3. Add the repository secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`. The two IDs
   are in `web/.vercel/project.json` after a local `vercel link` (`web/.vercel/` is gitignored).
4. Add `web` to the required checks on `main`.
5. For real data: an AWS IAM role the workflow assumes through GitHub OIDC, trusted only from `main`
   and allowed to read only `web/` in the bucket. Add its ARN as the secret `AWS_WEB_ROLE_ARN` and
   the bucket name as `DEMANDPULSE_S3_BUCKET`.

The deploy workflow skips itself until the Vercel secrets exist. If `SITE_DATA` is `real` and either
AWS secret is missing, the deploy fails instead of falling back to demo data.

Upload the real export (again after each pipeline rerun), then switch production to it:

```bash
uv run demandpulse web export --snapshot data/app --out data/web-real
aws s3 sync data/web-real "s3://$DEMANDPULSE_S3_BUCKET/web/" --delete --profile demandpulse
gh variable set SITE_DATA --body real
```

The next push to `main` deploys it, or run `gh workflow run "Deploy web" --ref main`. Roll back to
demo data (stays in place across later merges):

```bash
gh variable set SITE_DATA --body demo && gh workflow run "Deploy web" --ref main
```

Older production deployments keep their own `*.vercel.app` addresses, behind a Vercel login. To take
the real data down completely, also delete them in the Vercel dashboard (Deployments).

## Dataset

Source: [dunnhumby source files](https://www.dunnhumby.com/source-files/). About 300M transaction rows, 47M baskets, ~500K customers, ~5,000 products, ~760 stores and 117 fiscal weeks, delivered as weekly files in nine zips plus samples.

It is one denormalized fact table (one row per product per basket) plus a `time.csv` week calendar. There are no product names, unit prices, costs or promotion flags, so revenue means `spend` and margin or promotion analysis is out of scope. Baskets without a loyalty card have no customer code.

Data is never committed. The pipeline streams the public zips over HTTP and writes Parquet to a private S3 bucket (or a local directory for tests and offline work).

## Data pipeline

Real data is processed only in GitHub Actions, never on a laptop. The **Ingest Iowa data** workflow
streams each year that Iowa changed from the Iowa Data Hub into the private S3 bucket, builds Silver
and posts the quality report on the run's summary page.

```bash
uv run demandpulse sources                                     # the yearly Iowa datasets
gh workflow run "Ingest Iowa data"                             # every year Iowa changed
gh workflow run "Ingest Iowa data" -f years=2026 -f full_refresh=true
uv run demandpulse iowa-demo --out /tmp/iowa-demo                # synthetic lake + Gold, offline
uv run demandpulse --local-root /tmp/iowa-demo iowa-gold build --force   # force it: unchanged Silver skips the build
```

Each year of Iowa Liquor Sales is one zip on the Iowa Data Hub. Bronze streams it unchanged into
storage when Iowa's row count or coverage date changed; Silver writes typed Parquet by month; the
quality report checks each year against Iowa's own row count. Gold (`gold/iowa/`) is then built
with DuckDB: store, item, vendor, category, county and week dimensions; weekly store, family,
county, vendor and price-tier marts; a store scorecard; and a revenue bridge splitting each
period's change in sales to licensed stores into volume, price and mix. It is published only when
its checks pass. `iowa-demo` runs the same code on invented data. The rest of this README still
describes the dunnhumby build, which Phases 3–6 replace.

## Analytics warehouse (Gold)

```bash
uv run demandpulse gold build        # DuckDB marts over Silver, then validation checks
uv run demandpulse gold validate     # re-run the checks against the built marts
```

Dimensions (date, store, product hierarchy, customer) and marts for store and category KPIs,
regional and peer benchmarking, like-for-like growth, customer RFM and cohorts, basket mix and
revenue variance decomposition. KPI definitions, method notes and results are in
[docs/gold-layer.md](docs/gold-layer.md).

## Forecasting

```bash
uv run demandpulse forecast prepare              # weekly store x category panel from Gold
uv run demandpulse forecast backtest all --run main
uv run demandpulse forecast report --run main
```

Eight forecasters (seasonal naive, trailing mean, ETS, Holt-Winters, global LightGBM,
NeuralProphet, Greykite and equal-weight ensembles) are compared on identical series, cutoffs and
a 13-week horizon, with leakage guards and bootstrap confidence intervals. NeuralProphet and
Greykite run in their own locked environments under `envs/`. Method, results and caveats are in
[docs/forecasting.md](docs/forecasting.md).

## Revenue risk

```bash
uv run demandpulse risk run                      # score forecasts against hypothetical targets
```

Stores and store x category series are ranked by how likely they are to miss a revenue target
over the next 13 weeks, using only data known at each forecast origin, and the ranking is scored
against what happened (precision@K, recall@K, lift, shortfall captured) with an own-trend baseline
and an exact random baseline. A calibrated LightGBM classifier is evaluated as an exploratory
check, and a scenario planner shows what driver changes would close a gap. Targets are
hypothetical and all windows are historical. Method, results and caveats are in
[docs/revenue-risk.md](docs/revenue-risk.md).

## Dashboard

```bash
uv run demandpulse app export                      # copy the small marts and outputs from the lake
uv run demandpulse web export --snapshot data/app --out web/public/data
cd web && npm run dev                              # overview, stores, forecasts, risk, customers, compare, methodology
```

The site is static: it reads JSON built from a local snapshot (about 5 MB) and holds no
credentials; it never reads the basket fact. Pages, design and limitations are in
[docs/dashboard.md](docs/dashboard.md).

Never commit a real-data export: `web/public/data/` is gitignored, and CI and pull request previews
use only the demo data. Production reads the real export from the private S3 bucket (see
[Live site](#live-site)).

For Tableau Public, `uv run demandpulse tableau export` writes tidy CSVs from that snapshot to
`data/tableau/`; see [docs/tableau.md](docs/tableau.md) for the files and a build guide.

## Documentation

| Doc | What it covers |
|---|---|
| [docs/dashboard.md](docs/dashboard.md) | The React site: pages, features, data flow, design, tests and limitations |
| [docs/architecture.md](docs/architecture.md) | Data flow, layers, lake layout, design decisions and trade-offs |
| [docs/data-quality.md](docs/data-quality.md) | Every check, and what the full run found |
| [docs/model-evaluation.md](docs/model-evaluation.md) | How well each model worked and what is not established |
| [docs/case-study.md](docs/case-study.md) | A worked business example, labelled observed, backtest, scenario and hypothetical |
| [docs/tableau.md](docs/tableau.md) | CSV export and build guide for a Tableau Public workbook |
| [docs/tableau-handoff.md](docs/tableau-handoff.md) | Build plan, check values and hand-back rules for the Tableau workbook |
| [docs/teardown.md](docs/teardown.md) | How to remove the AWS resources |

## Stack

Python 3.12, uv, Polars, DuckDB, PyArrow, Parquet, LightGBM, statsmodels, pytest, Ruff, GitHub Actions. The dashboard is a static site in `web/`: Vite, React, TypeScript, Tailwind, shadcn/ui, Recharts, Framer Motion, Vitest and Playwright. NeuralProphet and Greykite run in their own locked environments under `envs/`, because their pinned pandas and numpy versions clash with the main project.

## Setup

```bash
uv sync --locked
cp .env.example .env     # then fill in the values
uv run pytest
```

Configuration is read from environment variables (`uv run --env-file .env ...`). AWS credentials come from the named profile (`AWS_PROFILE`, for example `demandpulse`) or, in GitHub Actions, from the workflow's OIDC role, and are never stored in this repo.

| Variable | Purpose |
|---|---|
| `AWS_PROFILE`, `AWS_REGION` | AWS profile (unset in GitHub Actions) and region (default `us-east-1`) |
| `DEMANDPULSE_S3_BUCKET` | Private bucket holding Bronze/Silver Parquet |
| `DEMANDPULSE_LOCAL_DATA_ROOT` | Local directory instead of S3 (set one, not both) |
| `DEMANDPULSE_LOG_LEVEL`, `DEMANDPULSE_LOG_FORMAT` | Log level, and `text` or `json` (one object per line on stderr) |
| `DEMANDPULSE_APP_DATA` | Folder the snapshot is exported to and read from (default `data/app`) |

## Development

```bash
uv run ruff check .
uv run ruff format --check .
uv run python -m demandpulse.hygiene   # no data files or secrets in Git
uv run pytest
cd web && npm run lint && npm run typecheck && npm test && npm run build && npm run check:bundle && npm run e2e
```

The web checks need the demo export in `web/public/data` (see above) and `npx playwright install` once for the browsers.

Work happens on one branch per phase, merged to `main` through a pull request after CI passes. CI runs the checks above (with a 90% coverage gate) on every pull request, runs a `web` job (lint, types, unit tests, build, bundle budget, Playwright) on the demo data, builds the pipeline image and runs the demo inside it, and never downloads the full dataset. Tests marked `integration` hit the real CDN and are excluded by default and in CI; run them with `uv run pytest -m integration`.

## Layout

```
src/demandpulse/   settings, storage, CLI, quality checks, hygiene guard
src/demandpulse/ingest/   source registry, remote zip reader, Bronze and Silver
src/demandpulse/warehouse/   DuckDB runner, SQL marts (sql/), validation checks
src/demandpulse/forecasting/   panel, metrics, backtest harness, models, runner and report
src/demandpulse/risk/   targets, shortfall probability, ranking backtest, classifier, scenarios, runner
src/demandpulse/app/   snapshot export and loader, and the view logic the web export reuses
src/demandpulse/web_export.py   page-ready JSON for the site, built from the snapshot
src/demandpulse/synthetic.py, demo.py   invented Silver data, the end-to-end demo and benchmark
web/               the React site (Vite, TypeScript), its unit and Playwright tests
envs/              isolated locked environments for NeuralProphet and Greykite
config/            dunnhumby source registry
docs/              pipeline, Gold, forecasting, risk, dashboard site, architecture and quality docs
tests/             unit tests (CI) and opt-in integration tests
.github/           CI and deploy workflows, PR template
```
