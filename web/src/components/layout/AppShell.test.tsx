import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { ThemeProvider } from "@/lib/theme";
import { manifestFixture } from "@/test/fixtures";
import { AppShell } from "./AppShell";

function renderShell(synthetic: boolean, path = "/stores") {
  const client = new QueryClient();
  client.setQueryData(["manifest"], { ...manifestFixture, synthetic, snapshot_created_at: "2026-10-24T00:32:16+00:00" });
  const router = createMemoryRouter(
    [{ path: "/", element: <AppShell />, children: [{ path: "*", element: <p>page body</p> }, { index: true, element: <p>page body</p> }] }],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

test("navigation lists every page and marks the current one", () => {
  renderShell(false);
  const nav = screen.getAllByRole("navigation", { name: "Main" })[0]!;
  for (const label of ["Overview", "Stores & regions", "Forecast accuracy", "Revenue risk", "Customers", "Compare stores", "Methodology"]) {
    expect(nav).toHaveTextContent(label);
  }
  expect(screen.getAllByRole("link", { current: "page" })[0]).toHaveTextContent("Stores & regions");
  expect(screen.getByText("page body")).toBeInTheDocument();
});

test("the demo badge shows only for synthetic data", () => {
  renderShell(true);
  expect(screen.getAllByText(/demo data/i).length).toBeGreaterThan(0);
});

test("no demo badge for real data", () => {
  renderShell(false);
  expect(screen.queryByText(/demo data/i)).not.toBeInTheDocument();
});

test("the dunnhumby credit shows once inside the main content for real data only", () => {
  renderShell(false);
  expect(within(screen.getByRole("main")).getAllByRole("link", { name: "dunnhumby, Let's Get Sort-of-Real" })).toHaveLength(1);
});

test("no dunnhumby credit for demo data", () => {
  renderShell(true);
  expect(screen.queryByRole("link", { name: "dunnhumby, Let's Get Sort-of-Real" })).not.toBeInTheDocument();
});

test("the theme toggle is labelled for screen readers", () => {
  renderShell(false);
  expect(screen.getAllByRole("button", { name: /switch to light theme/i }).length).toBeGreaterThan(0);
});

test("sidebar links keep the comparison window and nothing else", () => {
  renderShell(false, "/?window=window_vs_prior&region=E01&stores=STORE00001,STORE00002");
  const nav = screen.getAllByRole("navigation", { name: "Main" })[0]!;
  expect(within(nav).getByRole("link", { name: "Stores & regions" })).toHaveAttribute("href", "/stores?window=window_vs_prior");
  expect(within(nav).getByRole("link", { name: "Overview" })).toHaveAttribute("href", "/?window=window_vs_prior");
});

test("sidebar links carry no window when the URL has none", () => {
  renderShell(false, "/?region=E01");
  const nav = screen.getAllByRole("navigation", { name: "Main" })[0]!;
  expect(within(nav).getByRole("link", { name: "Stores & regions" })).toHaveAttribute("href", "/stores");
});

test("phone menu links keep the comparison window", async () => {
  renderShell(false, "/?window=window_vs_prior&region=E01");
  await userEvent.click(screen.getByRole("button", { name: "Open menu" }));
  const menu = await screen.findByRole("dialog", { name: "Menu" });
  expect(within(menu).getByRole("link", { name: "Customers" })).toHaveAttribute("href", "/customers?window=window_vs_prior");
});
