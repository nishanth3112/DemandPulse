import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { useEffect } from "react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import { manifestFixture, storesFixture } from "@/test/fixtures";
import StoresPage from "./StoresPage";

vi.mock("@/lib/media", () => ({ useIsPhone: () => true }));

let location = "";
function Probe() {
  const loc = useLocation();
  useEffect(() => {
    location = `${loc.pathname}${loc.search}`;
  });
  return <StoresPage />;
}

test("phones get cards and a sort control that writes the direction to the URL", async () => {
  const client = new QueryClient();
  client.setQueryData(["manifest"], manifestFixture);
  client.setQueryData(["page", "stores"], storesFixture);
  const router = createMemoryRouter([{ path: "/stores", element: <Probe /> }], { initialEntries: ["/stores"] });
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
  expect(screen.getByRole("button", { name: "Open STORE00001" })).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "Sort by" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Ascending" }));
  expect(location).toContain("dir=desc");
  await userEvent.click(screen.getByRole("button", { name: "Descending" }));
  expect(location).not.toContain("dir=desc");
});
