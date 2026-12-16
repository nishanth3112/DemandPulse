import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { manifestFixture, riskFixture } from "@/test/fixtures";
import type { Risk } from "@/lib/data/schemas";
import RiskPage from "./RiskPage";

// Count-ups show their final value at once, so the numbers can be asserted without waiting.
vi.mock("motion/react", async (orig) => ({ ...(await orig<typeof import("motion/react")>()), useReducedMotion: () => true }));

function renderPage(url = "/risk", risk: Risk = riskFixture) {
  const client = new QueryClient();
  client.setQueryData(["manifest"], manifestFixture);
  client.setQueryData(["page", "risk"], risk);
  const router = createMemoryRouter([{ path: "/risk", element: <RiskPage /> }], { initialEntries: [url] });
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
}

test("always shows the three caveats and every section", () => {
  renderPage();
  expect(screen.getByRole("heading", { name: "Revenue risk" })).toBeInTheDocument();
  expect(screen.getByText("Targets are hypothetical: last year's revenue, held flat or grown by recent network growth. The data has no budgets.")).toBeInTheDocument();
  expect(screen.getByText("Every window is historical, so whether a store missed is known only in hindsight.")).toBeInTheDocument();
  expect(screen.getByText("Probabilities rank stores well but are not calibrated chances.")).toBeInTheDocument();
  for (const name of ["Stores most at risk", "Where to look first", "How well the ranking works", "Scenario planner"]) {
    expect(screen.getByRole("region", { name })).toBeInTheDocument();
  }
});

test("defaults to the latest origin, the primary model and the first target", () => {
  renderPage();
  expect(screen.getByText(/did not beat the forecast probability/)).toBeInTheDocument();
  expect(screen.getAllByText("STORE00001").length).toBeGreaterThan(0);
});

test("recommendations exist only at the latest origin for the primary model", () => {
  renderPage("/risk?origin=13");
  expect(screen.getByText(/only for the latest origin/i)).toBeInTheDocument();
});

test("a missing dominant driver reads none", () => {
  renderPage();
  expect(screen.getAllByText("none").length).toBeGreaterThan(0);
});

const tile = (label: string) => screen.getAllByText(label).find((el) => el.nextElementSibling)?.nextElementSibling?.textContent;

test("moving the Traffic slider changes the planner's Gap after", async () => {
  renderPage();
  expect(tile("Gap before")).toBe("20.0K");
  expect(tile("Gap after")).toBe("16.4K");
  screen.getByRole("slider", { name: /Traffic/ }).focus();
  await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}");
  expect(tile("Gap after")).toBe("12.8K");
});

test("with no region or format the tiles show the exported headline", () => {
  renderPage();
  expect(tile("Stores scored")).toBe("3");
  expect(tile("Forecast below target")).toBe("2");
  expect(tile("Expected revenue below target")).toBe("16.5K");
  expect(tile("Missed in hindsight")).toBe("66.7%");
});

test("the tiles follow the region and format filters", () => {
  renderPage("/risk?region=E01");
  expect(tile("Stores scored")).toBe("2");
  expect(tile("Forecast below target")).toBe("1");
  expect(tile("Expected revenue below target")).toBe("13.5K");
  expect(tile("Missed in hindsight")).toBe("50.0%");
});

test("recommendations follow the selected origin and model", () => {
  const extra = { ...riskFixture.recommendations![0]!, origin: 13, rank: 1, store_code: "STORE00003" };
  renderPage("/risk?origin=13", { ...riskFixture, recommendations: [...riskFixture.recommendations!, extra] });
  const recs = within(screen.getByRole("region", { name: "Where to look first" }));
  expect(recs.getAllByRole("button", { name: "Open STORE00003" }).length).toBeGreaterThan(0);
  expect(recs.queryByRole("button", { name: "Open STORE00001" })).not.toBeInTheDocument();
});

test("recommendations for another model are not shown", () => {
  renderPage("/risk?model=own_trend");
  const recs = within(screen.getByRole("region", { name: "Where to look first" }));
  expect(recs.queryByRole("button", { name: "Open STORE00001" })).not.toBeInTheDocument();
  expect(recs.getByText(/only for the latest origin/i)).toBeInTheDocument();
});
