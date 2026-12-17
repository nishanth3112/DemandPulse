import { forecastsFixture, manifestFixture } from "@/test/fixtures";
import { methodologyFacts } from "./model";

test("facts are filled from the manifest and the forecast leaderboard", () => {
  const facts = Object.fromEntries(methodologyFacts(manifestFixture, forecastsFixture).map((f) => [f.label, f.value]));
  expect(facts).toEqual({
    Data: "Invented demo data shaped like the real dataset",
    Weeks: "30 weeks, 2006-04-10 to 2006-10-30",
    Stores: "3 stores in 2 regions and 2 formats",
    "Forecasting models": "4",
    Backtest: "1 rolling origin, 13 weeks ahead",
    "Best forecast": "Ensemble: 17.8% WAPE (seasonal naive 21.7%)",
  });
});

test("facts still read cleanly before the forecasts load, and for real data", () => {
  const facts = Object.fromEntries(methodologyFacts({ ...manifestFixture, synthetic: false }, undefined).map((f) => [f.label, f.value]));
  expect(facts.Data).toBe("dunnhumby's Let's Get Sort-of-Real dataset (synthetic retail transactions), shown as aggregates");
  expect(facts["Best forecast"]).toBe("n/a");
});
