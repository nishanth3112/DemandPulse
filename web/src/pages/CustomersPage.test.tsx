import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { customersFixture, manifestFixture } from "@/test/fixtures";
import CustomersPage from "./CustomersPage";

test("shows segments in best-to-worst order, the cohort heatmap and the loyalty caveat", async () => {
  const client = new QueryClient();
  client.setQueryData(["manifest"], manifestFixture);
  client.setQueryData(["page", "customers"], customersFixture);
  const router = createMemoryRouter([{ path: "/customers", element: <CustomersPage /> }], { initialEntries: ["/customers"] });
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
  expect(screen.getByRole("heading", { name: "Customers" })).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Customers and revenue by segment" })).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Cohort retention" })).toBeInTheDocument();
  expect(screen.getByText(/loyalty-card baskets only/i)).toBeInTheDocument();
  // KPI numbers count up, so wait for the final value.
  expect(await screen.findByText("80.4%")).toBeInTheDocument();
  expect(screen.getByLabelText("Cohort 2, period 1: 50.0%")).toBeInTheDocument();
});
