import { riskFixture } from "@/test/fixtures";
import { customScenario, filterRiskStores, rankingRows, riskHeadline, type RiskStore } from "./model";

const stores = [
  { store_code: "A", forecast: 100, target: 110 },
  { store_code: "B", forecast: 200, target: 190 },
  { store_code: "C", forecast: 50, target: 60 },
];

test("custom scenario matches the Python custom_scenario numbers", () => {
  const { rows, totals } = customScenario(stores, 0.02, 0.01, 0.005);
  expect(rows.map((r) => r.required_uplift)).toEqual([expect.closeTo(0.1, 9), 0, expect.closeTo(0.2, 9)]);
  expect(rows.map((r) => r.gap_before)).toEqual([10, 0, 10]);
  expect(rows[0]!.scenario_forecast).toBeCloseTo(103.5351, 9);
  expect(rows[0]!.gap_after).toBeCloseTo(6.4649, 9);
  expect(rows[2]!.gap_after).toBeCloseTo(8.23245, 9);
  expect(rows.map((r) => r.meets_target)).toEqual([false, true, false]);
  expect(rows[1]!.gap_closed_share).toBeNull();
  expect(rows[0]!.gap_closed_share).toBeCloseTo(0.35351, 9);
  expect(totals.gap_before).toBe(20);
  expect(totals.gap_after).toBeCloseTo(14.69735, 9);
  expect(totals.gap_closed_share).toBeCloseTo(0.2651325, 9);
  expect(totals.stores_meeting_target).toBe(1);
  expect(totals.stores).toBe(3);
});

test("a driver change of -100% or less is rejected", () => {
  expect(() => customScenario(stores, -1, 0, 0)).toThrow(/-100%/);
});

test("ranking rows filter by grain, target and k, best precision first", () => {
  const rows = rankingRows(riskFixture.ranking, "store", "flat_yoy", 0.1);
  expect(rows.map((r) => r.model)).toEqual(["ensemble", "ensemble", "own_trend", "random"]);
  expect(rows.every((r) => r.grain === "store" && r.k_fraction === 0.1)).toBe(true);
});

test("risk stores filter by region and format", () => {
  const all = riskFixture.targets.flat_yoy!.origins["17"]!.models.ensemble!.stores;
  expect(filterRiskStores(all, "E01", null).map((r) => r.store_code)).toEqual(["STORE00001", "STORE00003"]);
  expect(filterRiskStores(all, null, "SS")).toHaveLength(2);
});

const flat = riskFixture.targets.flat_yoy!.origins["17"]!.models.ensemble!;

test("the headline of all stores is the exported headline", () => {
  expect(riskHeadline(flat.stores)).toEqual(flat.headline);
});

test("the headline follows the filtered stores like risk_headline in Python", () => {
  expect(riskHeadline(filterRiskStores(flat.stores, "E01", null))).toEqual({
    stores: 2, forecast_below_target: 1, revenue_at_risk: 13_500, missed_in_hindsight: 0.5,
  });
});

test("revenue at risk skips nulls and is null only when every store lacks it; no stores give zeros and nulls", () => {
  const rows: RiskStore[] = flat.stores.map((s, i) => ({ ...s, revenue_at_risk: i === 0 ? null : s.revenue_at_risk }));
  expect(riskHeadline(rows).revenue_at_risk).toBe(3_000);
  expect(riskHeadline(rows.map((s) => ({ ...s, revenue_at_risk: null }))).revenue_at_risk).toBeNull();
  expect(riskHeadline([])).toEqual({ stores: 0, forecast_below_target: 0, revenue_at_risk: null, missed_in_hindsight: null });
});
