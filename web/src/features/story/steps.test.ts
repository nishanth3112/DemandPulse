import { forecastsFixture, manifestFixture, overviewFixture, riskFixture } from "@/test/fixtures";
import { caption, STEPS } from "./steps";

const data = { overview: overviewFixture, forecasts: forecastsFixture, risk: riskFixture };

test("six steps, each pointing at a page section", () => {
  expect(STEPS.map((s) => [s.path, s.target])).toEqual([
    ["/", "Weekly revenue"],
    ["/", "What changed revenue"],
    ["/", "Like-for-like growth by region"],
    ["/forecasts", "Forecast error by model"],
    ["/risk", "Stores most at risk"],
    ["/risk", "Scenario planner"],
  ]);
});

test("captions are filled from the data", () => {
  expect(caption(0, manifestFixture, data)).toBe(
    "Last 13 weeks vs the same weeks a year earlier: revenue 260.0K, -1.1%; like-for-like stores -1.2%.",
  );
  expect(caption(1, manifestFixture, data)).toBe("The largest change came from price and mix (revenue per unit): -1.7K.");
  expect(caption(2, manifestFixture, data)).toBe("Strongest region: E01 (-0.1%). Weakest: W02 (-2.1%).");
  expect(caption(3, manifestFixture, data)).toBe(
    "Ensemble has the lowest error, 17.8% WAPE, against 21.7% for the seasonal naive baseline.",
  );
  expect(caption(4, manifestFixture, data)).toBe(
    "2 of 3 stores are forecast below target (Flat: same weeks last year); 16.5K of expected revenue is below target.",
  );
  expect(caption(5, manifestFixture, data)).toBe(
    "Move the sliders to see what a change in traffic, basket size or price and mix would do to the forecast gap.",
  );
});

test("a caption is null when its page data is missing", () => {
  expect(caption(0, manifestFixture, {})).toBeNull();
  expect(caption(3, manifestFixture, {})).toBeNull();
});
