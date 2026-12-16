import { act, render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import { useOptionalParam, useParam } from "./url-state";

/** Renders a probe inside a memory router and exposes the hook's latest value and the URL. */
function setup<T>(hook: () => T, url: string) {
  let location = "";
  const result = { current: undefined as T };
  function Probe() {
    result.current = hook();
    const loc = useLocation();
    location = `${loc.pathname}${loc.search}`;
    return null;
  }
  const router = createMemoryRouter([{ path: "*", element: <Probe /> }], { initialEntries: [url] });
  render(<RouterProvider router={router} />);
  return { result, location: () => location };
}

const MEASURES = ["revenue", "baskets"] as const;

test("reads a valid value and falls back on an invalid one", () => {
  expect(setup(() => useParam("measure", MEASURES, "revenue"), "/?measure=baskets").result.current[0]).toBe("baskets");
  expect(setup(() => useParam("measure", MEASURES, "revenue"), "/?measure=nope").result.current[0]).toBe("revenue");
});

test("setting one parameter keeps the others", () => {
  const { result, location } = setup(() => useParam("measure", MEASURES, "revenue"), "/?region=E01");
  act(() => result.current[1]("baskets"));
  expect(location()).toContain("region=E01");
  expect(location()).toContain("measure=baskets");
});

test("setting the fallback removes the parameter", () => {
  const { result, location } = setup(() => useParam("measure", MEASURES, "revenue"), "/?measure=baskets&region=E01");
  act(() => result.current[1]("revenue"));
  expect(location()).not.toContain("measure");
  expect(location()).toContain("region=E01");
});

test("optional parameters accept null and ignore unknown values", () => {
  const { result, location } = setup(() => useOptionalParam("region", ["E01", "E02"]), "/?region=ZZ");
  expect(result.current[0]).toBeNull();
  act(() => result.current[1]("E02"));
  expect(location()).toContain("region=E02");
  act(() => result.current[1](null));
  expect(location()).not.toContain("region");
});
