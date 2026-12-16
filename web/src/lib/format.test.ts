import { formatCount, formatNumber, formatPct, formatRevenue } from "./format";

test("revenue is compact and never carries a currency symbol", () => {
  expect(formatRevenue(66_743_481.37)).toBe("66.74M");
  expect(formatRevenue(412_500)).toBe("412.5K");
  expect(formatRevenue(950)).toBe("950");
  expect(formatRevenue(-1_258_000)).toBe("-1.26M");
  expect(formatRevenue(2_500_000_000)).toBe("2.50B");
});

test("revenue promotes to the next unit when rounding reaches 1000", () => {
  expect(formatRevenue(999_999.6)).toBe("1.00M");
  expect(formatRevenue(999_999_999.6)).toBe("1.00B");
  expect(formatRevenue(-999_999.6)).toBe("-1.00M");
  expect(formatRevenue(999.6)).toBe("1.0K");
});

test("values just under a unit stay in the smaller unit until rounding reaches 1000", () => {
  expect(formatRevenue(960)).toBe("960");
  expect(formatRevenue(999.4)).toBe("999");
  expect(formatRevenue(999.6)).toBe("1.0K");
  expect(formatRevenue(1049)).toBe("1.0K");
  expect(formatRevenue(999_949)).toBe("999.9K");
  expect(formatRevenue(999_999.6)).toBe("1.00M");
  expect(formatRevenue(-999_999.6)).toBe("-1.00M");
  expect(formatRevenue(999_999_999.6)).toBe("1.00B");
});

test("percentages from fractions, optionally signed", () => {
  expect(formatPct(-0.0112)).toBe("-1.1%");
  expect(formatPct(0.021, { signed: true })).toBe("+2.1%");
  expect(formatPct(0, { signed: true })).toBe("0.0%");
  expect(formatPct(-0.00004)).toBe("0.0%");
  expect(formatPct(-0.00004, { signed: true })).toBe("0.0%");
  expect(formatPct(0.00004, { signed: true })).toBe("0.0%");
  expect(formatPct(-0.0004, { decimals: 2 })).toBe("-0.04%");
  expect(formatPct(0.96053, { decimals: 1 })).toBe("96.1%");
});

test("numbers and counts", () => {
  expect(formatNumber(12.5221)).toBe("12.52");
  expect(formatCount(5_330_071)).toBe("5,330,071");
});

test("missing values read n/a", () => {
  for (const f of [formatRevenue, formatNumber, formatCount, (v: number | null) => formatPct(v)]) {
    expect(f(null)).toBe("n/a");
    expect(f(Number.NaN)).toBe("n/a");
  }
});
