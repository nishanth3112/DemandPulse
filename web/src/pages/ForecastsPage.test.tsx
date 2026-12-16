import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { forecastsFixture, manifestFixture, storeFileFixture } from "@/test/fixtures";
import ForecastsPage from "./ForecastsPage";

function renderPage(url = "/forecasts", extra: Record<string, typeof storeFileFixture> = {}) {
  const client = new QueryClient();
  client.setQueryData(["manifest"], manifestFixture);
  client.setQueryData(["page", "forecasts"], forecastsFixture);
  client.setQueryData(["store", "STORE00001"], storeFileFixture);
  for (const [code, f] of Object.entries(extra)) client.setQueryData(["store", code], f);
  const router = createMemoryRouter([{ path: "/forecasts", element: <ForecastsPage /> }], { initialEntries: [url] });
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
}

test("shows the headline, the leaderboard and every section for the main run", async () => {
  renderPage();
  expect(screen.getByRole("heading", { name: "Forecast accuracy" })).toBeInTheDocument();
  expect(await screen.findByText("17.8%")).toBeInTheDocument();
  for (const name of ["Forecast error by model", "Error by aggregation level", "Error by horizon", "Error by store format", "Improvement over seasonal naive", "Network forecast vs actual", "Store explorer"]) {
    expect(screen.getByRole("region", { name })).toBeInTheDocument();
  }
  expect(screen.getByText(/chosen after seeing these results/i)).toBeInTheDocument();
});

test("the run parameter switches to the robustness run", async () => {
  renderPage("/forecasts?run=robustness");
  expect(await screen.findByText("18.7%")).toBeInTheDocument();
});

test("the store explorer follows the explore parameter", async () => {
  renderPage("/forecasts?explore=STORE00001");
  expect((await screen.findAllByText(/STORE00001/)).length).toBeGreaterThan(0);
});

const explorer = () => screen.findByRole("region", { name: "Store explorer" });
const store2 = {
  ...storeFileFixture,
  profile: { ...storeFileFixture.profile, store_code: "STORE00002" },
  forecasts: storeFileFixture.forecasts.map((r) => ({ ...r, actual: r.actual + 1000, forecast: r.forecast + 1000 })),
};

test("the explore parameter picks the store in the explorer", async () => {
  renderPage("/forecasts?explore=STORE00002", { STORE00002: store2 });
  const card = await explorer();
  expect(within(card).getAllByText(/STORE00002/).length).toBeGreaterThan(0);
  expect(within(card).queryByText(/STORE00001/)).toBeNull();
});

test("the model parameter drives the explorer rank and summary", async () => {
  renderPage("/forecasts?explore=STORE00001&model=seasonal_naive");
  const card = await explorer();
  expect(within(card).getByText(/STORE00001: Seasonal naive WAPE .*rank 1 of 3/)).toBeInTheDocument();
  expect(within(card).getByText(/STORE00001 at origin week 17: Seasonal naive WAPE/)).toBeInTheDocument();
  expect(within(card).getByRole("combobox", { name: "Model" })).toHaveTextContent("Seasonal naive");
});

test("a model with no forecasts for the store falls back to the primary model", async () => {
  renderPage("/forecasts?explore=STORE00001&model=lightgbm");
  const card = await explorer();
  expect(within(card).getByText(/STORE00001: Ensemble WAPE .*rank 1 of 3/)).toBeInTheDocument();
  expect(within(card).queryByText(/LightGBM/)).toBeNull();
  expect(within(card).getByRole("combobox", { name: "Model" })).toHaveTextContent("Ensemble");
});

test("the explorer table lists one row per week with a column per model", async () => {
  renderPage("/forecasts?explore=STORE00001");
  const card = await explorer();
  await userEvent.click(within(card).getByRole("switch", { name: "View as table" }));
  expect(within(card).getAllByRole("row")).toHaveLength(14);
  expect(within(card).getByRole("columnheader", { name: "Seasonal naive" })).toBeInTheDocument();
});

test("an unknown origin falls back to the latest origin", async () => {
  renderPage("/forecasts?origin=999");
  expect(await screen.findAllByRole("combobox", { name: "Forecast origin" })).not.toHaveLength(0);
  for (const c of screen.getAllByRole("combobox", { name: "Forecast origin" })) expect(c).toHaveTextContent("Origin week 17");
  expect(within(await explorer()).getByText(/at origin week 17/)).toBeInTheDocument();
});

test("the explorer says so when the store has no forecasts at the origin", async () => {
  renderPage("/forecasts?explore=STORE00003", { STORE00003: { ...storeFileFixture, profile: { ...storeFileFixture.profile, store_code: "STORE00003" }, forecasts: [] } });
  expect(await within(await explorer()).findByText("No forecasts for this store at origin week 17")).toBeInTheDocument();
});

test("the Origins tile shows the origins as plain text", async () => {
  renderPage();
  const tile = (await screen.findByText("Origins")).parentElement as HTMLElement;
  expect(tile).toHaveTextContent("Origins17");
});
