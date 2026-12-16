import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { manifestFixture, riskFixture } from "@/test/fixtures";
import RiskPage from "./RiskPage";

function renderPage(url = "/risk") {
  const client = new QueryClient();
  client.setQueryData(["manifest"], manifestFixture);
  client.setQueryData(["page", "risk"], riskFixture);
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

test("moving the Traffic slider changes the planner's Gap after", async () => {
  renderPage();
  const label = (await screen.findAllByText("Gap after")).find((el) => el.nextElementSibling);
  const read = () => label?.nextElementSibling?.textContent ?? "";
  await waitFor(() => expect(read()).toMatch(/\d/));
  await new Promise((r) => setTimeout(r, 1200));
  const before = read();
  screen.getByRole("slider", { name: /Traffic/ }).focus();
  await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}");
  await waitFor(() => expect(read()).not.toBe(before), { timeout: 3000 });
});
