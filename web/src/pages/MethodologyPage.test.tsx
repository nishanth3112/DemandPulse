import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { forecastsFixture, manifestFixture } from "@/test/fixtures";
import MethodologyPage from "./MethodologyPage";

function renderPage() {
  const client = new QueryClient();
  client.setQueryData(["manifest"], manifestFixture);
  client.setQueryData(["page", "forecasts"], forecastsFixture);
  const router = createMemoryRouter([{ path: "/methodology", element: <MethodologyPage /> }], { initialEntries: ["/methodology"] });
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
}

test("the pipeline has six stages and shows the chosen stage's checks", async () => {
  renderPage();
  expect(screen.getByRole("heading", { name: "How it works" })).toBeInTheDocument();
  const pipeline = screen.getByRole("region", { name: "Pipeline" });
  expect(within(pipeline).getAllByRole("button")).toHaveLength(6);
  await userEvent.click(within(pipeline).getByRole("button", { name: /Forecasts/ }));
  expect(within(pipeline).getByRole("button", { name: /Forecasts/ })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByText("Leakage guards: only data known at each origin")).toBeInTheDocument();
});

test("figures come from the data and the caveats are visible", () => {
  renderPage();
  expect(screen.getByText("30 weeks, 2006-04-10 to 2006-10-30")).toBeInTheDocument();
  expect(screen.getByText("Ensemble: 17.8% WAPE (seasonal naive 21.7%)")).toBeInTheDocument();
  expect(screen.getByText("Customer views cover loyalty-card baskets only.")).toBeInTheDocument();
  expect(screen.getByText("This build shows invented demo data; the real results stay off the public site.")).toBeInTheDocument();
});
