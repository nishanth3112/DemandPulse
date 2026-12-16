import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, Outlet, RouterProvider, useLocation } from "react-router";
import { forecastsFixture, manifestFixture, overviewFixture, riskFixture } from "@/test/fixtures";
import StoryOverlay from "./StoryOverlay";

function Probe() {
  const l = useLocation();
  return <output data-testid="loc">{l.pathname + l.search}</output>;
}

function renderAt(url: string, home: ReactNode = <section aria-label="Weekly revenue">overview</section>) {
  const client = new QueryClient();
  client.setQueryData(["manifest"], manifestFixture);
  client.setQueryData(["page", "overview"], overviewFixture);
  client.setQueryData(["page", "forecasts"], forecastsFixture);
  client.setQueryData(["page", "risk"], riskFixture);
  const layout = (<><Outlet /><StoryOverlay /><Probe /></>);
  const router = createMemoryRouter(
    [{
      path: "/",
      element: layout,
      children: [
        { index: true, element: home },
        { path: "forecasts", element: <section aria-label="Forecast error by model">forecasts</section> },
        { path: "risk", element: <p>risk</p> },
      ],
    }],
    { initialEntries: [url] },
  );
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
}

const loc = () => screen.getByTestId("loc").textContent;

test("steps through the story, navigating between pages", async () => {
  renderAt("/?story=1");
  expect(await screen.findByText("Step 1 of 6")).toBeInTheDocument();
  expect(screen.getByText(/revenue 260\.0K, -1\.1%/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Back" })).toBeDisabled();
  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(loc()).toBe("/?story=2");
  expect(screen.getByText(/price and mix \(revenue per unit\): -1\.7K/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(loc()).toBe("/forecasts?story=4");
  expect(screen.getByText(/17\.8% WAPE/)).toBeInTheDocument();
  await userEvent.keyboard("{ArrowLeft}");
  expect(loc()).toBe("/?story=3");
});

test("Escape ends the story and keeps the page", async () => {
  renderAt("/forecasts?story=4");
  await screen.findByText("Step 4 of 6");
  await userEvent.keyboard("{Escape}");
  expect(loc()).toBe("/forecasts");
  expect(screen.queryByText("Step 4 of 6")).not.toBeInTheDocument();
});

test("the last step finishes the story", async () => {
  renderAt("/risk?story=6");
  await userEvent.click(await screen.findByRole("button", { name: "Finish" }));
  expect(loc()).toBe("/risk");
});

test("arrow keys on a slider do not change the step", async () => {
  renderAt(
    "/?story=1",
    <>
      <section aria-label="Weekly revenue">overview</section>
      <div role="slider" tabIndex={0} aria-label="Traffic" aria-valuenow={2} />
    </>,
  );
  await screen.findByText("Step 1 of 6");
  screen.getByRole("slider").focus();
  await userEvent.keyboard("{ArrowRight}");
  expect(loc()).toBe("/?story=1");
});

test("Alt+ArrowLeft (browser Back) does not change the step", async () => {
  renderAt("/?story=2");
  await screen.findByText("Step 2 of 6");
  await userEvent.keyboard("{Alt>}{ArrowLeft}{/Alt}");
  expect(loc()).toBe("/?story=2");
});
