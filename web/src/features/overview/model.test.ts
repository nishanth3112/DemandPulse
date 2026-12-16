import { overviewFixture } from "@/test/fixtures";
import { kpiSparks, missionShares, tradingMatrix, weeklySeries } from "./model";

const weekly = overviewFixture.weekly;

test("weekly series sums every matching row per week", () => {
  const all = weeklySeries(weekly, { region: null, format: null, measure: "revenue" });
  expect(all).toHaveLength(30);
  // week 1: (5010+100+50) + (5010+100) + (5010+50) + 5010 = 20340
  expect(all[0]!.value).toBe(20340);
  const e01ls = weeklySeries(weekly, { region: "E01", format: "LS", measure: "revenue" });
  expect(e01ls[0]!.value).toBe(5160);
  const baskets = weeklySeries(weekly, { region: null, format: null, measure: "baskets" });
  expect(baskets[0]!.value).toBe(4 * 401);
});

test("rolling mean is null before 13 weeks, then the trailing 13-week average", () => {
  const s = weeklySeries(weekly, { region: "E01", format: "LS", measure: "revenue" });
  expect(s[11]!.rolling).toBeNull();
  const expected = s.slice(0, 13).reduce((a, r) => a + r.value, 0) / 13;
  expect(s[12]!.rolling).toBeCloseTo(expected, 6);
});

test("sparks cover the last 26 weeks of network totals", () => {
  const sparks = kpiSparks(weekly);
  expect(sparks.revenue).toHaveLength(26);
  expect(sparks.avgBasket[0]).toBeCloseTo(sparks.revenue[0]! / sparks.baskets[0]!, 9);
  expect(sparks.stores.every((v) => v === 4)).toBe(true);
});

test("mission shares sum to one for a format and for the network", () => {
  for (const format of ["LS", null]) {
    const shares = missionShares(overviewFixture.missions, format);
    expect(shares.reduce((a, s) => a + s.share, 0)).toBeCloseTo(1, 9);
  }
  expect(missionShares(overviewFixture.missions, "LS").find((s) => s.mission === "Grocery")?.share).toBeCloseTo(0.7, 9);
});

test("trading matrix looks up a weekday and hour and knows its maximum", () => {
  const m = tradingMatrix(overviewFixture.trading, "LS");
  expect(m.weekdays).toEqual([1, 2]);
  expect(m.hours).toEqual([9, 10]);
  expect(m.value(1, 9)).toBe(0.25);
  expect(m.value(3, 9)).toBeNull();
  expect(m.max).toBe(0.25);
});

test("rolling mean is keyed by week: a missing week leaves no average until 13 weeks are present again", () => {
  const gapped = weekly.filter((r) => !(r.week_idx === 7 && r.store_region === "E01" && r.store_format === "LS"));
  const s = weeklySeries(gapped, { region: "E01", format: "LS", measure: "revenue" });
  for (const r of s.filter((x) => x.week_idx >= 7 && x.week_idx <= 19)) expect(r.rolling).toBeNull();
  const wk = (i: number) => s.find((x) => x.week_idx === i)!;
  let sum = 0;
  for (let i = 8; i <= 20; i++) sum += wk(i).value;
  expect(wk(20).rolling).toBeCloseTo(sum / 13, 6);
});
