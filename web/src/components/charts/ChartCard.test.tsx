import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { ChartCard } from "./ChartCard";

test("a chart with a table downloads its rows as CSV, named after the view and filters", async () => {
  const blobs: Blob[] = [];
  const names: string[] = [];
  URL.createObjectURL = vi.fn((b: Blob) => (blobs.push(b), "blob:test"));
  URL.revokeObjectURL = vi.fn();
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    names.push(this.download);
  });
  const card = (
    <ChartCard
      title="Forecast error by model"
      summary="s"
      table={{ columns: [{ key: "m", label: "Model" }, { key: "w", label: "WAPE" }], rows: [{ m: "Ensemble", w: "17.8%" }] }}
    >
      <p>chart</p>
    </ChartCard>
  );
  const router = createMemoryRouter([{ path: "/forecasts", element: card }], { initialEntries: ["/forecasts?run=main"] });
  render(<RouterProvider router={router} />);
  await userEvent.click(screen.getByRole("button", { name: "Download Forecast error by model as CSV" }));
  expect(names).toEqual(["demandpulse_forecasts_forecast-error-by-model_run-main.csv"]);
  expect(await blobs[0]!.text()).toBe("Model,WAPE\r\nEnsemble,17.8%\r\n");
  // text() hides a leading byte-order mark, so check the raw bytes: Excel needs it to read UTF-8.
  expect([...new Uint8Array(await blobs[0]!.arrayBuffer()).slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  click.mockRestore();
});

test("a chart without a table has no download button", () => {
  const router = createMemoryRouter([{ path: "/", element: <ChartCard title="T" summary="s"><p>chart</p></ChartCard> }]);
  render(<RouterProvider router={router} />);
  expect(screen.queryByRole("button", { name: /as CSV/ })).not.toBeInTheDocument();
});
