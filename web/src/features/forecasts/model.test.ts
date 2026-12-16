import { forecastsFixture, storeFileFixture } from "@/test/fixtures";
import { bestModel, cutVsNaive, grouped, networkSeries, storeSeries } from "./model";

const main = forecastsFixture.runs.main!;

test("best model and the cut versus seasonal naive come from the leaderboard", () => {
  expect(bestModel(main.leaderboard)?.model).toBe("ensemble");
  expect(cutVsNaive(main.leaderboard)).toBeCloseTo(1 - 0.178 / 0.217, 9);
  expect(cutVsNaive(main.leaderboard.filter((r) => r.model !== "seasonal_naive"))).toBeNull();
});

test("grouped pivots long rows into one row per group with a column per model", () => {
  const rows = grouped(main.levels, "level", ["ensemble", "seasonal_naive"]);
  expect(rows.map((r) => r.level)).toEqual(["Series (store x category)", "Store", "Category", "Network"]);
  expect(rows[1]!.ensemble).toBeCloseTo(0.178 / 2, 9);
  expect(rows[0]).not.toHaveProperty("lightgbm");
});

test("network series has actual once and a column per model with forecasts", () => {
  const s = networkSeries(main.network, 17, ["ensemble", "seasonal_naive", "lightgbm"]);
  expect(s).toHaveLength(13);
  expect(s[0]).toMatchObject({ actual: 20_000, ensemble: 20_100, seasonal_naive: 20_100 });
  expect(s[0]).not.toHaveProperty("lightgbm");
});

test("store series reads one store's forecasts for a run and origin", () => {
  const s = storeSeries(storeFileFixture, "robustness", 13, ["ensemble"]);
  expect(s).toHaveLength(13);
  expect(s[0]).toMatchObject({ actual: 5200, ensemble: 5100 });
  expect(storeSeries(storeFileFixture, "main", 13, ["ensemble"])).toEqual([]);
});
