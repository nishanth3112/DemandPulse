import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { useEffect } from "react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import { manifestFixture, storesFixture } from "@/test/fixtures";
import StoresPage from "./StoresPage";

afterEach(() => vi.unstubAllGlobals());

let location = "";
function Probe() {
  const loc = useLocation();
  useEffect(() => {
    location = `${loc.pathname}${loc.search}`;
  });
  return <StoresPage />;
}

function renderPage(url = "/stores") {
  const client = new QueryClient();
  client.setQueryData(["manifest"], manifestFixture);
  client.setQueryData(["page", "stores"], storesFixture);
  const router = createMemoryRouter([{ path: "/stores", element: <Probe /> }], { initialEntries: [url] });
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
}

const codes = () => within(screen.getByRole("table")).getAllByRole("rowheader").map((c) => c.textContent);

test("lists every store, weakest growth first, with n/a for missing growth", () => {
  renderPage();
  expect(screen.getByRole("heading", { name: "Stores and regions" })).toBeInTheDocument();
  expect(codes()).toEqual(["STORE00001", "STORE00002", "STORE00003"]);
  expect(within(screen.getByRole("table")).getAllByText("n/a").length).toBeGreaterThan(0);
});

test("filters come from the URL", () => {
  renderPage("/stores?region=E01&lfl=1");
  expect(codes()).toEqual(["STORE00001"]);
});

test("clicking a column header sorts and writes the sort to the URL", async () => {
  renderPage();
  await userEvent.click(screen.getByRole("button", { name: /Revenue$/ }));
  expect(location).toContain("sort=current_revenue");
  // A new column keeps the current direction (ascending), so the smallest revenue comes first.
  expect(codes()[0]).toBe("STORE00003");
});

test("opening a store writes the store parameter", async () => {
  renderPage();
  await userEvent.click(screen.getByRole("button", { name: "Open STORE00002" }));
  expect(location).toContain("store=STORE00002");
});

test("a search with no match shows an empty state", () => {
  renderPage("/stores?q=zzz");
  expect(screen.getByText("No stores match these filters")).toBeInTheDocument();
});

test("a deep-linked window shows the loading state, not default-window rows, until the manifest loads", () => {
  vi.stubGlobal("fetch", () => new Promise(() => {}));
  const client = new QueryClient();
  client.setQueryData(["page", "stores"], storesFixture);
  const router = createMemoryRouter([{ path: "/stores", element: <StoresPage /> }], { initialEntries: ["/stores?window=window_vs_prior"] });
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
});
