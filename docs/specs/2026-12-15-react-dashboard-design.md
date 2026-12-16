# React dashboard: design

Status: approved in brainstorming on 2026-12-15, awaiting written-spec review.

## 1. Goal

Replace the Streamlit dashboard with a professional, responsive React web app that is hosted publicly
on Vercel with the synthetic demo data, and that shows the real dunnhumby results when run locally.
The look is "Midnight analytics" (dark by default, with a light mode), the motion level is
"Expressive", and it works on phones, tablets, laptops and wide monitors.

### Decisions already made

| Topic | Decision |
|---|---|
| Approach | A separate Vite + React site, not Streamlit styling or React islands inside Streamlit |
| Streamlit | Fully retired: app code, tests and dependencies removed; the Python data and view modules stay |
| Real data | Supported locally through the same export; the public build only ever uses demo data |
| Hosting | Vercel, deployed from GitHub Actions |
| Delivery | One branch and one PR, built as ordered, separately verified commits |
| Visual style | Midnight analytics: deep navy, teal accent, dark default, light mode toggle that is remembered |
| Motion | Expressive (Framer Motion), settles in about 1.5 s, off under `prefers-reduced-motion` |
| Extras | Command palette, filters in the URL, store drawer, CSV download, methodology page, guided story mode, store comparison |
| Data layer | Python shapes every number (existing view functions), React only filters, sorts and runs the scenario multiplication |

### Constraints

- The public site shows only invented demo data. Publishing results from the dunnhumby data is not
  confirmed as allowed; real numbers stay on the owner's machine and in the existing docs.
- No backend, no secrets in the site, no AWS access from the site or the export.
- Generated data stays out of Git (`web/public/data/` is gitignored).
- Numbers shown must come from the exported JSON. Text that contains numbers (story captions,
  methodology figures) is a template filled from that JSON.
- No claims beyond the data: revenue is `spend`, targets are hypothetical, forecasts are backtests.

## 2. Architecture

```
DemandPulse/
├── src/demandpulse/web_export.py   snapshot -> page-ready JSON, reusing demandpulse.app views
├── web/                            Vite + React + TypeScript site
│   ├── src/
│   │   ├── pages/        Overview, Stores, Forecasts, Risk, Customers, Compare, Methodology
│   │   ├── components/   ui/ (shadcn), charts/, kpi/, layout/
│   │   ├── features/     command palette, store drawer, story mode, csv export
│   │   ├── lib/          data loading + zod schemas, formatting, scenario math, URL state
│   │   └── styles/       design tokens (dark and light)
│   ├── public/data/      generated JSON (gitignored)
│   └── e2e/              Playwright tests
├── .github/workflows/ci.yml          adds the `web` job; `docker` job changes
└── .github/workflows/deploy-web.yml  Vercel preview (PR) and production (main) deploys
```

### Stack

| Area | Choice |
|---|---|
| Build | Vite, React, TypeScript (strict) |
| Styling | Tailwind CSS with CSS-variable design tokens |
| Components | shadcn/ui on Radix primitives |
| Charts | shadcn charts (Recharts); custom SVG heatmap and waterfall components |
| Motion | Framer Motion |
| Routing | React Router |
| Validation | zod schemas for every JSON file |
| Fonts | Geist Sans, self-hosted, tabular figures for numbers |
| Unit and component tests | Vitest, Testing Library |
| End-to-end tests | Playwright, with axe accessibility checks |
| Package manager | npm, `package-lock.json` committed |

## 3. Data contract

### Export command

```bash
uv run demandpulse web export --snapshot data/app --out web/public/data       # real data, locally
uv run demandpulse web export --snapshot data/demo/app --out web/public/data  # demo data, CI and public
```

It reads only the dashboard snapshot (never the lake), calls the existing view functions in
`demandpulse.app.views`, `risk_views` and `forecast_views`, and writes JSON files. The manifest is
written last, so a partial export is detectable. Row sets are written as
`{"columns": [...], "rows": [[...]]}` (about half the size of one object per row), floats are
rounded to 6 decimals (4 decimals double-rounded shares: 0.9605263 showed as 96.0% instead of 96.1%), dates are ISO strings, and NaN becomes `null` so the files are strict JSON.
A new export first removes any `stores/` folder from an earlier export, so real-data store files
cannot leak into a demo export.

### Files

| File | Contents |
|---|---|
| `manifest.json` | `schema_version`, snapshot `created_at`, `synthetic` flag, store list (code, region, format, lifecycle), and the available comparisons, runs, origins, models and targets with their labels |
| `overview.json` | Per comparison window: network KPIs, revenue bridge, region table, category contribution, region x category mix matrix. Weekly revenue and baskets pre-summed by week x region x format (filters and the 13-week average are computed in the browser from these sums). Trading pattern per format. Basket mission mix per format |
| `stores.json` | Store scorecard rows for each comparison window |
| `forecasts.json` | Model leaderboard and accuracy by level, horizon, origin and format per run; improvement vs baseline with confidence bounds; network forecast weeks; per-store error rank per run, origin and model |
| `risk.json` | Per target, origin and model: ranked stores (only the columns the page and scenario planner use: store, region, format, target, forecast, shortfall, relative gap, probability, revenue at risk, actual, realised outcome); headline figures; ranking-quality summaries with random and own-trend baselines; classifier metrics and verdict; recommendations. The scenario planner reads the ranked stores of the primary model, so it needs no separate section |
| `customers.json` | RFM segment table, cohort retention matrix (one-week final period excluded), loyalty coverage |
| `stores/<store_code>.json` | One per store: weekly history, forecasts for each run, origin and model, scorecard rows, risk windows, store detail |

Size budgets (real data, uncompressed): each page file under 2.5 MB, each store file under 100 KB.
The demo data is far smaller. Vercel serves JSON compressed.

### Validation

- Python: export unit tests, a contract test that exports the demo snapshot and checks every file
  and required key, and a size-budget test.
- TypeScript: zod schemas parse every file at load; a Vitest test parses the freshly exported demo
  JSON. CI runs the Python export and then this test, so a contract break fails before deploy.
- A schema mismatch at runtime shows an error card naming the file, not a blank page.

## 4. Pages

All filters and selections are URL query parameters. Invalid values fall back to defaults.

| Route | Content |
|---|---|
| `/` Overview | Five KPI cards with sparklines (revenue, like-for-like, baskets, average basket, stores trading); weekly revenue with region, format and revenue/baskets controls and the compared weeks shaded; revenue-bridge waterfall; region growth bars; category contribution; region x category heatmap (centred on 100); trading-pattern heatmap; basket missions |
| `/stores` | Searchable, sortable scorecard (cards on phones), region and format filters, row opens the store drawer |
| `/forecasts` | Run switch; leaderboard; accuracy by level, horizon and format; improvement vs baseline with error bars; network forecast vs actual; store explorer (store, origin, model) |
| `/risk` | Target, origin and model controls with hypothetical-target and hindsight notes always visible; at-risk stores; where to look first; ranking quality vs random and own-trend; classifier verdict; scenario planner (traffic, basket size, price/mix sliders and store count; totals and chart update live) |
| `/customers` | Segment customer vs revenue share; segment table; cohort retention heatmap |
| `/compare` | 2-4 stores: side-by-side KPI table with the best value per row marked, overlaid weekly trends, forecast error per store |
| `/methodology` | Animated pipeline diagram (zips -> S3 Bronze/Silver -> DuckDB Gold -> forecasts -> risk -> export) with stage details and checks; how forecasts are scored; caveats |

The global top bar holds the comparison window picker, search (command palette), story mode and the
theme toggle. A "Demo data" badge shows whenever `manifest.synthetic` is true.

## 5. Design system

### Tokens

| Token | Dark (default) | Light |
|---|---|---|
| Background | `#070B14` | `#F6F7F9` |
| Panel | `#0E1524` to `#0B1220` gradient | `#FFFFFF` |
| Line | `#1C2638` | `#E4E7EC` |
| Text | `#E6EDF7` | `#0B1220` |
| Muted text | `#7C8AA5` | `#667085` |
| Accent | `#2DD4BF` | `#0F766E` |
| Up | `#34D399` | `#047857` |
| Down | `#FB7185` | `#BE123C` |
| Demo badge | `#F59E0B` | `#B45309` |

Model colours are fixed across all charts (one colour per model, distinct from the store colours
used in comparisons). Green and rose are used only where up or down carries meaning. All text meets
WCAG AA contrast in both themes.

### Spacing, type and shape

- 4 px spacing grid; card padding 16-20 px; grid gaps 12-16 px.
- Geist Sans; scale 12, 13, 14, 16, 20, 24, 30 px; tabular figures for all numbers.
- Card radius 12 px; thin borders in dark mode, soft shadows in light mode.
- One shared chart theme (axes, grid, tooltip, colours), swapped with the theme. Line charts do not
  start at zero when that would flatten the series.

### Responsive layout

| Width | Layout |
|---|---|
| 1536 px and up | Content max 1440 px, centred; lower sections three across |
| 1280-1535 px | Full sidebar (brand, navigation, demo note); five KPIs in a row |
| 768-1279 px | Icon rail with tooltips; KPIs three per row; charts stack |
| Under 768 px | Top bar with slide-in navigation sheet; KPIs two per row; tables become stacked cards; touch targets at least 44 px; drawer becomes a bottom sheet |

### Motion (Expressive)

- Entrance: cards rise with a 70 ms stagger, numbers count up, sparklines and chart lines draw in,
  change pills pop. Settles in about 1.5 s.
- Hover: cards lift with a cursor-following glow; charts show a crosshair and tooltip.
- Navigation: page cross-fade with an 8 px slide; the active sidebar item glides; drawer and sheets
  slide in.
- Data change: charts morph to new values and KPIs count to new numbers.
- Theme change: colours fade over about 250 ms.
- `prefers-reduced-motion`: all motion off, content appears immediately.

### States and accessibility

- Every data view has loading (skeleton), empty (message and how to widen filters), error (message
  and retry) and normal states.
- Full keyboard navigation, visible focus rings, ⌘K / Ctrl+K for the palette, Esc closes overlays.
- Each chart has a text summary for screen readers and a "view as table" toggle.

## 6. Features

1. **Command palette:** pages, stores (code, region, format) and actions (theme, comparison window,
   story mode, compare, CSV download). Full-screen sheet on phones.
2. **URL state:** window, region, format, run, origin, model, target, k, store and compare set as
   query parameters; links reproduce views; back undoes filter changes.
3. **Store drawer:** opens from any store mention; loads `stores/<code>.json`; KPIs vs format peers,
   117-week trend with compared windows shaded, latest forecast vs actual with error rank, risk
   status for the chosen target, "Add to comparison" and "Open in forecasts".
4. **CSV download:** every table and chart (through its table view) downloads the rows on screen with
   active filters, built in the browser; file names carry the view and filters.
5. **Methodology page:** as in section 4; fixed text, figures from the data.
6. **Story mode:** six steps (revenue dip, bridge, regions, forecast accuracy, at-risk stores,
   scenario), each navigating and setting filters, with a spotlight and a caption card (Next, Back,
   Esc). Captions are templates filled from the JSON.
7. **Store comparison:** as in section 4; selection lives in the URL.

## 7. Build, tests, CI and deployment

### Local

```bash
uv run demandpulse demo --out data/demo
uv run demandpulse web export --snapshot data/demo/app --out web/public/data
cd web && npm ci && npm run dev
```

Scripts in `web/package.json`: `dev`, `build`, `preview`, `lint`, `typecheck`, `test`, `e2e`.

### Tests

- Python: export units, contract test on the demo snapshot, size budgets.
- Vitest: formatting, scenario arithmetic (matched against Python `custom_scenario` results), URL
  state with invalid values, CSV building, story caption templates, components (KPI card, view
  states, theme toggle, palette), zod parsing of exported demo JSON.
- Playwright at 390, 820, 1440 and 1920 px in both themes: every page loads without console errors;
  drawer, palette, story mode and comparison work; no horizontal overflow; KPI cards equal height;
  axe accessibility scan passes.

### CI (`.github/workflows/ci.yml`)

- `ci` (Python): unchanged.
- `web` (new): uv and Node setup, demo build, web export, `npm ci`, lint, typecheck, Vitest,
  `vite build`, Playwright.
- `docker`: builds the pipeline image, runs the demo inside it, and checks the web export writes a
  valid manifest.
- Recommended for the owner: add `web` to the required checks on `main`.

### Deployment (`.github/workflows/deploy-web.yml`)

- Pull requests: build as in CI, then `vercel deploy --prebuilt`; the preview URL is posted on the PR.
- Merge to `main`: `vercel deploy --prebuilt --prod`.
- Only demo data is built in CI.
- The site is built in CI, not by Vercel: from `web/`, `vercel pull`, `vercel build`, then
  `vercel deploy --prebuilt` (with `--prod` on `main`).
- Owner setup: create the Vercel project with the Vite framework preset and the Root Directory left
  blank (the CLI already runs from `web/`), and add the repository secrets `VERCEL_TOKEN`,
  `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`.

### `vercel.json`

- SPA rewrite of all paths to `index.html`.
- Headers: strict Content-Security-Policy (self only, no third-party scripts), `X-Content-Type-Options:
  nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`.
- Long cache for hashed assets; JSON revalidates.

### Performance

Entry JavaScript (the entry script and its modulepreloads) under 250,000 bytes gzip, with route chunks
such as the charts loading on top; route-level code splitting, self-hosted fonts, the
overview usable within about 2 s on a mid-range phone.

### Repository hygiene

The hygiene check rejects tracked files over 1 MB. If `package-lock.json` exceeds that, it gets a
named exemption (and is skipped for secret scanning like `uv.lock`). Generated JSON stays ignored.

## 8. Retiring Streamlit

- Remove `src/demandpulse/app/{main,pages,ui,charts,risk_charts,forecast_charts}.py`,
  `streamlit_app.py`, `.streamlit/`, and their tests (`test_app_pages.py`, `test_app_ui.py`,
  `test_streamlit_app.py`, chart tests, and the Streamlit page checks in `test_demo_e2e.py`).
- Remove `streamlit` and `plotly` from `pyproject.toml` and `uv.lock`.
- Keep `demandpulse.app.{snapshot,export,views,risk_views,forecast_views}` (used by the CLI, the
  demo, the Tableau export and the web export), the `app export` command, the demo and the Tableau
  export.
- Docker image becomes the pipeline image (non-root, locked dependencies, `demandpulse` entry point).
- The owner deletes the Streamlit Community Cloud app once the Vercel site is live.

## 9. Documentation changes

- README: quick start (demo, export, `npm run dev`), the live site link, local real-data use, stack.
- `docs/dashboard.md`: rewritten for the web app.
- `docs/architecture.md`: export step and site.
- `docs/tableau.md`, `docs/tableau-handoff.md`: compare against the web dashboard instead of Streamlit.
- `CLAUDE.md`: stack line updated to the new frontend stack.

## 10. Delivery order

One branch (`feature/react-dashboard`) and one PR, as ordered commits, each verified in a clean
worktree without `data/`:

1. Web export and contract tests
2. Web scaffold, tooling and design tokens
3. Layout, theme, navigation and shared states
4. Overview page
5. Stores page and store drawer
6. Forecasts page
7. Risk page and scenario planner
8. Customers page
9. Compare and methodology pages
10. Command palette, story mode and CSV download
11. CI `web` job and Vercel deploy workflow
12. Streamlit removal and Docker change
13. Documentation

## 11. Risks

- One large PR is hard to review; ordered commits keep each step readable.
- Heatmap and waterfall are custom components; each has tests.
- CI time grows by a few minutes for the Node build and Playwright.
- `VERCEL_TOKEN` lives only in GitHub Actions secrets.
- Only demo data is deployed, so the licence position does not change.

## 12. Out of scope

User accounts, server-side code, live data, editing data from the site, publishing real results.
