import { forecastsFixture, storeFileFixture, storesFixture } from "@/test/fixtures";
import { filterScorecard, latestForecast, riskStatus, sortScorecard, storeRank } from "./model";

const rows = storesFixture.comparisons.window_vs_year_ago!;

test("filters by region, format, like-for-like and search text", () => {
  expect(filterScorecard(rows, { region: "E01", format: null, lfl: false, q: "" }).map((r) => r.store_code)).toEqual(["STORE00001", "STORE00003"]);
  expect(filterScorecard(rows, { region: null, format: "SS", lfl: true, q: "" }).map((r) => r.store_code)).toEqual(["STORE00002"]);
  expect(filterScorecard(rows, { region: null, format: null, lfl: false, q: "00003" }).map((r) => r.store_code)).toEqual(["STORE00003"]);
  expect(filterScorecard(rows, { region: null, format: null, lfl: false, q: "store00002" })).toHaveLength(1);
});

test("sorts either way and always puts nulls last", () => {
  const asc = sortScorecard(rows, "revenue_growth", "asc").map((r) => r.store_code);
  const desc = sortScorecard(rows, "revenue_growth", "desc").map((r) => r.store_code);
  expect(asc).toEqual(["STORE00001", "STORE00002", "STORE00003"]);
  expect(desc).toEqual(["STORE00002", "STORE00001", "STORE00003"]);
  expect(sortScorecard(rows, "store_code", "desc")[0]!.store_code).toBe("STORE00003");
});

test("latest forecast picks the run's latest origin for the model and computes WAPE from its rows", () => {
  const f = latestForecast(storeFileFixture, "main", "ensemble");
  expect(f?.origin).toBe(17);
  expect(f?.rows).toHaveLength(13);
  const actual = f!.rows.reduce((a, r) => a + r.actual, 0);
  const err = f!.rows.reduce((a, r) => a + Math.abs(r.actual - r.forecast), 0);
  expect(f?.wape).toBeCloseTo(err / actual, 9);
  expect(latestForecast(storeFileFixture, "main", "lightgbm")).toBeNull();
});

test("risk status and store rank read the matching rows", () => {
  expect(riskStatus(storeFileFixture, "ensemble", 17, "flat_yoy")?.forecast_shortfall).toBe(15_000);
  expect(riskStatus(storeFileFixture, "ensemble", 13, "flat_yoy")).toBeNull();
  const ranks = forecastsFixture.runs.main!.store_ranks;
  expect(storeRank(ranks, 17, "ensemble", "STORE00001")).toEqual({ rank: 1, of: 3, wape: 0.08 });
  expect(storeRank(ranks, 17, "ensemble", "STORE00003")).toEqual({ rank: 3, of: 3, wape: 0.12 });
  expect(storeRank(ranks, 17, "ensemble", "NOPE")).toBeNull();
});
