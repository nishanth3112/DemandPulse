import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { manifestFixture, overviewFixture } from "@/test/fixtures";
import OverviewPage from "./OverviewPage";

function renderPage(url = "/") {
  const client = new QueryClient();
  client.setQueryData(["manifest"], manifestFixture);
  client.setQueryData(["page", "overview"], overviewFixture);
  const router = createMemoryRouter([{ path: "/", element: <OverviewPage /> }], { initialEntries: [url] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

test("shows the heading, the five KPIs and every section", async () => {
  renderPage();
  expect(screen.getByRole("heading", { name: "Executive overview" })).toBeInTheDocument();
  // "Revenue" and "Baskets" also label the weekly chart's measure toggle, so allow several matches.
  for (const label of ["Revenue", "Like-for-like growth", "Baskets", "Average basket", "Stores trading"]) {
    expect(screen.getAllByText(label).length).toBeGreaterThan(0);
  }
  for (const section of ["Weekly revenue", "What changed revenue", "Like-for-like growth by region", "Categories pulling growth up and down", "Regional category mix", "When customers shop", "Basket missions"]) {
    expect(screen.getByRole("region", { name: section })).toBeInTheDocument();
  }
  expect(await screen.findByText("-1.1%")).toBeInTheDocument();
});

test("the window in the URL picks the comparison", async () => {
  renderPage("/?window=window_vs_prior");
  expect(await screen.findByText("+5.8%")).toBeInTheDocument();
});

test("an unknown window falls back to the default", async () => {
  renderPage("/?window=nonsense");
  expect(await screen.findByText("-1.1%")).toBeInTheDocument();
});

test("the measure parameter switches the weekly chart to baskets", () => {
  renderPage("/?measure=baskets");
  expect(screen.getByRole("region", { name: "Weekly baskets" })).toBeInTheDocument();
});

test("the trading pattern can be viewed as a table", () => {
  renderPage();
  const region = screen.getByRole("region", { name: "When customers shop" });
  expect(within(region).getByRole("switch", { name: "View as table" })).toBeInTheDocument();
});
