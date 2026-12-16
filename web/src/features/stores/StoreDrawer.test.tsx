import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { useEffect } from "react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import { forecastsFixture, manifestFixture, storeFileFixture } from "@/test/fixtures";
import { StoreDrawer } from "./StoreDrawer";

let location = "";
function Probe() {
  const loc = useLocation();
  useEffect(() => {
    location = `${loc.pathname}${loc.search}`;
  });
  return <StoreDrawer />;
}

function renderDrawer(url: string) {
  const client = new QueryClient();
  client.setQueryData(["manifest"], manifestFixture);
  client.setQueryData(["page", "forecasts"], forecastsFixture);
  client.setQueryData(["store", "STORE00001"], storeFileFixture);
  const router = createMemoryRouter([{ path: "*", element: <Probe /> }], { initialEntries: [url] });
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
}

test("opens for the store in the URL with its profile, trend, forecast and risk", async () => {
  renderDrawer("/stores?store=STORE00001");
  expect(await screen.findByRole("dialog", { name: /STORE00001/ })).toBeInTheDocument();
  expect(screen.getByText(/E01 · LS/)).toBeInTheDocument();
  expect(await screen.findByRole("region", { name: "Weekly revenue" })).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Latest forecast" })).toBeInTheDocument();
  // The rank shows in the card header and in the screen-reader summary.
  expect(screen.getAllByText(/1 of 3 stores/).length).toBeGreaterThan(0);
  expect(screen.getByText(/Forecast below target/)).toBeInTheDocument();
});

test("stays closed for an unknown store", async () => {
  renderDrawer("/stores?store=NOPE");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("add to comparison goes to the compare page with the store", async () => {
  renderDrawer("/stores?region=E01&store=STORE00001");
  await screen.findByRole("dialog");
  await userEvent.click(await screen.findByRole("button", { name: "Add to comparison" }));
  expect(location).toBe("/compare?stores=STORE00001");
});

test.each([
  ["/compare?stores=STORE00002&store=STORE00001", "/compare?stores=STORE00002,STORE00001"],
  ["/compare?stores=A,B,C,STORE00002&store=STORE00001", "/compare?stores=B,C,STORE00002,STORE00001"],
  ["/compare?stores=STORE00001&store=STORE00001", "/compare?stores=STORE00001"],
])("add to comparison from %s", async (from, to) => {
  renderDrawer(from);
  await screen.findByRole("dialog");
  await userEvent.click(await screen.findByRole("button", { name: "Add to comparison" }));
  expect(location).toBe(to);
});

test("the risk card names its target and origin", async () => {
  renderDrawer("/stores?store=STORE00001");
  expect(await screen.findByText(/Target: Flat: same weeks last year \(hypothetical\) · origin week 17/)).toBeInTheDocument();
});

test("the header shows the exported WAPE", async () => {
  renderDrawer("/stores?store=STORE00001");
  await screen.findByRole("dialog");
  expect(await screen.findByText(/WAPE 8\.0%/)).toBeInTheDocument();
});

test("drawer links keep the comparison window but not other filters", async () => {
  renderDrawer("/stores?window=window_vs_prior&region=E01&store=STORE00001");
  await screen.findByRole("dialog");
  await userEvent.click(await screen.findByRole("button", { name: "Add to comparison" }));
  expect(location).toBe("/compare?stores=STORE00001&window=window_vs_prior");
});

test("open in forecasts keeps the comparison window", async () => {
  renderDrawer("/stores?window=window_vs_prior&store=STORE00001");
  await screen.findByRole("dialog");
  await userEvent.click(await screen.findByRole("button", { name: /Open in forecasts/ }));
  expect(location).toBe("/forecasts?explore=STORE00001&window=window_vs_prior");
});
