import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { ThemeProvider } from "@/lib/theme";
import { manifestFixture, storeFileFixture } from "@/test/fixtures";
import { AppShell } from "./AppShell";

function renderShell(path = "/") {
  const client = new QueryClient();
  client.setQueryData(["manifest"], manifestFixture);
  client.setQueryData(["store", "STORE00002"], storeFileFixture);
  const router = createMemoryRouter(
    [{ path: "/", element: <AppShell />, children: [{ index: true, element: <p>home</p> }, { path: "*", element: <p>page body</p> }] }],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  return router;
}

const PLACEHOLDER = "Search pages, stores and actions";

test("Ctrl+K opens the palette and a store opens its drawer on the current page", async () => {
  const router = renderShell("/risk");
  await userEvent.keyboard("{Control>}k{/Control}");
  await userEvent.type(await screen.findByPlaceholderText(PLACEHOLDER), "STORE00002");
  await userEvent.keyboard("{Enter}");
  expect(router.state.location.pathname).toBe("/risk");
  expect(new URLSearchParams(router.state.location.search).get("store")).toBe("STORE00002");
  expect(screen.queryByPlaceholderText(PLACEHOLDER)).not.toBeInTheDocument();
});

test("the search button opens the palette and a page entry navigates", async () => {
  const router = renderShell("/");
  await userEvent.click(screen.getByRole("button", { name: PLACEHOLDER }));
  await userEvent.type(await screen.findByPlaceholderText(PLACEHOLDER), "Customers");
  await userEvent.keyboard("{Enter}");
  expect(router.state.location.pathname).toBe("/customers");
});

test("the theme action switches the theme", async () => {
  renderShell("/");
  const before = document.documentElement.className;
  await userEvent.keyboard("{Control>}k{/Control}");
  await userEvent.type(await screen.findByPlaceholderText(PLACEHOLDER), "theme");
  await userEvent.keyboard("{Enter}");
  expect(document.documentElement.className).not.toBe(before);
});

test("Escape closes the palette", async () => {
  renderShell("/");
  await userEvent.keyboard("{Control>}k{/Control}");
  await screen.findByPlaceholderText(PLACEHOLDER);
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByPlaceholderText(PLACEHOLDER)).not.toBeInTheDocument();
});
