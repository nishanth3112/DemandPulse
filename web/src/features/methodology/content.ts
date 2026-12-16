export type Stage = { id: string; title: string; what: string; checks: string[] };

export const STAGES: Stage[] = [
  {
    id: "source",
    title: "Source files",
    what: "Weekly transaction files in dunnhumby's public zips, streamed over HTTP and never saved to disk.",
    checks: ["Zip members read with HTTP range requests", "File format verified, not assumed"],
  },
  {
    id: "lake",
    title: "Bronze and Silver",
    what: "Each week becomes Parquet in a private S3 bucket: Bronze as delivered, Silver typed and normalised.",
    checks: ["Schema checks on every file", "Resumable manifests", "Row counts reconciled against the source"],
  },
  {
    id: "gold",
    title: "Gold warehouse",
    what: "DuckDB marts over Silver: store and category KPIs, like-for-like growth, customer segments and cohorts, basket mix and the revenue bridge.",
    checks: ["Validation checks after every build", "Fiscal weeks mapped through the calendar file"],
  },
  {
    id: "forecasts",
    title: "Forecasts",
    what: "Every model is scored on the same series, cutoffs and 13-week horizon at rolling origins.",
    checks: ["Leakage guards: only data known at each origin", "Bootstrap confidence intervals against seasonal naive"],
  },
  {
    id: "risk",
    title: "Revenue risk",
    what: "Stores are ranked by how likely they are to miss a hypothetical target, then the ranking is scored against what happened.",
    checks: ["Random and own-trend baselines", "Hindsight kept apart from what was known at the origin"],
  },
  {
    id: "export",
    title: "Web export",
    what: "Python view functions shape every number into JSON files; this site only filters, sorts and formats them.",
    checks: ["Schemas checked in Python and in the browser", "A size budget for every file"],
  },
];

export const SCORING = [
  "WAPE: the sum of absolute errors divided by the sum of actual revenue, so big series weigh more. Lower is better.",
  "Bias: the sum of errors divided by the sum of actuals. Negative means the forecast ran low.",
  "Each origin forecasts the next 13 weeks from history up to that week only; results are averaged over origins.",
  "Improvement over seasonal naive comes with a 95% bootstrap interval; a model counts as better only when the interval stays above zero.",
];

export const CAVEATS = [
  "Revenue is the dataset's spend. There are no prices, costs or promotion flags, so there are no margin or promotion effects.",
  "Customer views cover loyalty-card baskets only.",
  "Forecasts are backtests on history, not live predictions.",
  "Revenue targets are hypothetical; the data has no budgets.",
  "Probabilities rank stores well but are not calibrated chances.",
];

export const DEMO_CAVEAT = "This build shows invented demo data; the real results stay off the public site.";
