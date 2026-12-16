import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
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

test("the theme toggle is labelled for screen readers", () => {
  renderShell(false);
  expect(screen.getAllByRole("button", { name: /switch to light theme/i }).length).toBeGreaterThan(0);
});
