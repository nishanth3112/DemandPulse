import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { forecastsFixture, manifestFixture, storeFileFixture } from "@/test/fixtures";
import ComparePage from "./ComparePage";

const second = {
  ...storeFileFixture,
  profile: { ...storeFileFixture.profile, store_code: "STORE00002", store_region: "W02", store_format: "SS" },
  scorecard: storeFileFixture.scorecard.map((r) => ({ ...r, current_revenue: 90_000, revenue_growth: 0.03 })),
};

function renderAt(url: string) {
  const client = new QueryClient();
  client.setQueryData(["manifest"], manifestFixture);
  client.setQueryData(["page", "forecasts"], forecastsFixture);
  client.setQueryData(["store", "STORE00001"], storeFileFixture);
  client.setQueryData(["store", "STORE00002"], second);
  const router = createMemoryRouter([{ path: "/compare", element: <ComparePage /> }], { initialEntries: [url] });
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
  return router;
}

const cellsOf = (table: HTMLElement, metric: string) =>
  within(within(table).getByRole("rowheader", { name: metric }).closest("tr")!).getAllByRole("cell");

test("the side-by-side table marks the best store on each row", async () => {
  renderAt("/compare?stores=STORE00001,STORE00002");
  expect(screen.getByRole("heading", { name: "Compare stores" })).toBeInTheDocument();
  const table = await screen.findByRole("table", { name: "Side by side" });
  const revenue = cellsOf(table, "Revenue");
  expect(revenue[0]).toHaveTextContent(/150\.0K.*best/);
  expect(revenue[1]).not.toHaveTextContent(/best/);
  expect(cellsOf(table, "Revenue growth")[1]).toHaveTextContent(/\+3\.0%.*best/);
  expect(cellsOf(table, "Forecast error (WAPE)")[0]).toHaveTextContent(/8\.0%.*best/);
  for (const cell of cellsOf(table, "Rank in region")) expect(cell).not.toHaveTextContent(/best/);
  expect(screen.getByRole("region", { name: "Weekly revenue" })).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Forecast error" })).toBeInTheDocument();
});

test("fewer than two valid stores shows how to add more", () => {
  renderAt("/compare?stores=STORE00001,BAD,STORE00001");
  expect(screen.getByText("Pick at least two stores")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Remove STORE00001" })).toBeInTheDocument();
  expect(screen.queryByRole("table", { name: "Side by side" })).not.toBeInTheDocument();
});

test("removing a store updates the URL", async () => {
  const router = renderAt("/compare?stores=STORE00001,STORE00002");
  await userEvent.click(screen.getByRole("button", { name: "Remove STORE00002" }));
  expect(router.state.location.search).toBe("?stores=STORE00001");
});

test("the store picker adds a store", async () => {
  const router = renderAt("/compare?stores=STORE00001");
  await userEvent.click(screen.getByRole("button", { name: "Add store" }));
  await userEvent.type(await screen.findByPlaceholderText("Search stores by code, region or format"), "STORE00003");
  await userEvent.keyboard("{Enter}");
  expect(router.state.location.search).toBe("?stores=STORE00001%2CSTORE00003");
});
