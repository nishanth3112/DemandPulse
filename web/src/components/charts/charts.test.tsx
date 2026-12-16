import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { ChartCard } from "./ChartCard";
import { Heatmap } from "./Heatmap";
import { divergingColor } from "./scales";
import { waterfallBars } from "./waterfall-bars";

test("chart card shows a summary for screen readers and toggles a data table", async () => {
  render(
    <MemoryRouter>
    <ChartCard
      title="Region growth"
      summary="E01 grew most, E03 fell most."
      table={{ columns: [{ key: "region", label: "Region" }, { key: "g", label: "Growth" }], rows: [{ region: "E01", g: "+1.0%" }] }}
    >
      <div>chart</div>
    </ChartCard>
    </MemoryRouter>,
  );
  expect(screen.getByText("E01 grew most, E03 fell most.")).toHaveClass("sr-only");
  await userEvent.click(screen.getByRole("switch", { name: "View as table" }));
  expect(screen.getByRole("table")).toHaveTextContent("+1.0%");
});

test("waterfall bars float each change on the running total", () => {
  const bars = waterfallBars([
    { label: "Base", value: 100, kind: "total" },
    { label: "Traffic", value: -10, kind: "delta" },
    { label: "Price", value: 4, kind: "delta" },
    { label: "Current", value: 94, kind: "total" },
  ]);
  expect(bars.map((b) => [b.low, b.high, b.tone])).toEqual([
    [0, 100, "total"],
    [90, 100, "down"],
    [90, 94, "up"],
    [0, 94, "total"],
  ]);
});

test("diverging colour is neutral at 100 and clamps beyond the span", () => {
  expect(divergingColor(100)).toBe("color-mix(in oklab, var(--panel) 100%, var(--accent) 0%)");
  expect(divergingColor(145)).toBe(divergingColor(130));
  expect(divergingColor(60)).toContain("var(--down)");
});

test("heatmap cells carry their value as an accessible label", () => {
  render(
    <Heatmap
      label="Test heatmap"
      rows={["E01"]}
      cols={["G1", "G2"]}
      value={(_r, c) => (c === "G1" ? 104 : null)}
      color={divergingColor}
      format={(v) => (v === null ? "n/a" : v.toFixed(0))}
    />,
  );
  expect(screen.getByLabelText("E01, G1: 104")).toBeInTheDocument();
  expect(screen.getByLabelText("E01, G2: n/a")).toBeInTheDocument();
});
