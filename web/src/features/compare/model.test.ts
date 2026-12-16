import { storeFileFixture } from "@/test/fixtures";
import { bestIndices, compareRows, mergeWeekly, parseCompare } from "./model";

const codes = ["S1", "S2", "S3", "S4", "S5"];

test("parseCompare keeps known codes once, in order, at most four", () => {
  expect(parseCompare("S2,BAD,S1,S2", codes)).toEqual(["S2", "S1"]);
  expect(parseCompare("S1,S2,S3,S4,S5", codes)).toEqual(["S1", "S2", "S3", "S4"]);
  expect(parseCompare(null, codes)).toEqual([]);
  expect(parseCompare("", codes)).toEqual([]);
});

test("bestIndices marks the best values, ties included, and nothing when there is no contest", () => {
  expect([...bestIndices([3, null, 5], "high")]).toEqual([2]);
  expect([...bestIndices([0.1, 0.08, 0.08], "low")]).toEqual([1, 2]);
  expect(bestIndices([3, 3, null], "high").size).toBe(0);
  expect(bestIndices([5, null], "high").size).toBe(0);
});

test("compareRows formats each metric and marks the best store", () => {
  const a = storeFileFixture.scorecard[0]!;
  const b = { ...a, current_revenue: 90_000, revenue_growth: 0.03 };
  const rows = compareRows([a, b], [0.08, 0.1], ["E01", "E01"]);
  const byKey = Object.fromEntries(rows.map((r) => [r.key, r]));
  expect(byKey.revenue!.display).toEqual(["150.0K", "90.0K"]);
  expect([...byKey.revenue!.best]).toEqual([0]);
  expect(byKey.growth!.display).toEqual(["-4.0%", "+3.0%"]);
  expect([...byKey.growth!.best]).toEqual([1]);
  expect(byKey.rank!.display).toEqual(["4 of 60", "4 of 60"]);
  expect(byKey.rank!.best.size).toBe(0);
  expect([...byKey.wape!.best]).toEqual([0]);
});

test("compareRows marks rank best only when all stores are in one region", () => {
  const a = { ...storeFileFixture.scorecard[0]!, revenue_rank_in_region: 3 };
  const b = { ...a, revenue_rank_in_region: 7 };
  expect([...compareRows([a, b], [null, null], ["E01", "E01"]).find((r) => r.key === "rank")!.best]).toEqual([0]);
  expect(compareRows([a, b], [null, null], ["E01", "W02"]).find((r) => r.key === "rank")!.best.size).toBe(0);
});

test("compareRows reads n/a for a store with no scorecard in the window", () => {
  const rows = compareRows([storeFileFixture.scorecard[0]!, null], [0.08, null], ["E01", "E01"]);
  expect(rows.find((r) => r.key === "revenue")!.display).toEqual(["150.0K", "n/a"]);
  expect(rows.find((r) => r.key === "revenue")!.best.size).toBe(0);
});

test("mergeWeekly lines stores up by week", () => {
  const b = {
    ...storeFileFixture,
    profile: { ...storeFileFixture.profile, store_code: "STORE00002" },
    weekly: storeFileFixture.weekly.slice(2, 4).map((w) => ({ ...w, revenue: 1 })),
  };
  const merged = mergeWeekly([storeFileFixture, b]);
  expect(merged).toHaveLength(30);
  expect(merged[0]).toEqual({ week_idx: 1, week_start: storeFileFixture.weekly[0]!.week_start, STORE00001: 5000 });
  expect(merged[2]).toMatchObject({ week_idx: 3, STORE00001: 5020, STORE00002: 1 });
});
