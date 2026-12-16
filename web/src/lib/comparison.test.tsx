import { render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { useComparison, withWindow } from "./comparison";

let manifest: { comparisons: { id: string; label: string }[] } | undefined;
vi.mock("@/lib/data/queries", () => ({ useManifest: () => ({ data: manifest }) }));

function setup(url: string) {
  const result = { current: undefined as unknown as ReturnType<typeof useComparison> };
  function Probe() {
    result.current = useComparison();
    return null;
  }
  render(<RouterProvider router={createMemoryRouter([{ path: "*", element: <Probe /> }], { initialEntries: [url] })} />);
  return result.current;
}

const loaded = {
  comparisons: [
    { id: "window_vs_prior", label: "Prior" },
    { id: "window_vs_year_ago", label: "Year ago" },
  ],
};

test("is not ready until the manifest has loaded", () => {
  manifest = undefined;
  expect(setup("/?window=window_vs_prior").ready).toBe(false);
});

test("is ready with the requested window once loaded", () => {
  manifest = loaded;
  const c = setup("/?window=window_vs_prior");
  expect(c.ready).toBe(true);
  expect(c.id).toBe("window_vs_prior");
});

test("an unknown window falls back to the first id", () => {
  manifest = loaded;
  expect(setup("/?window=nope").id).toBe("window_vs_prior");
});

const IDS = ["window_vs_prior", "window_vs_year_ago"];

test("withWindow carries only a known window from the current search", () => {
  expect(withWindow("/stores", "?window=window_vs_prior&region=E01&store=S1", IDS)).toBe("/stores?window=window_vs_prior");
  expect(withWindow("/compare?stores=A,B", "?window=window_vs_prior", IDS)).toBe("/compare?stores=A,B&window=window_vs_prior");
  expect(withWindow("/stores", "?region=E01", IDS)).toBe("/stores");
  expect(withWindow("/stores", "?window=nope", IDS)).toBe("/stores");
  expect(withWindow("/stores", "", [])).toBe("/stores");
});
