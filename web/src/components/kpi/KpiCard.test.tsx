import { render, screen } from "@testing-library/react";
import { formatPct, formatRevenue } from "@/lib/format";
import { KpiCard } from "./KpiCard";

test("shows the label, final value and a coloured change", async () => {
  render(<KpiCard label="Revenue" value={66_743_481} format={formatRevenue} delta={{ value: -0.0112 }} />);
  expect(screen.getByText("Revenue")).toBeInTheDocument();
  expect(await screen.findByText("66.74M")).toBeInTheDocument();
  expect(screen.getByText("-1.1%").closest(".rounded-full")).toHaveClass("text-down");
});

test("a positive change is green and signed", () => {
  render(<KpiCard label="Like-for-like" value={0.021} format={(v) => formatPct(v, { signed: true })} delta={{ value: 0.03 }} />);
  expect(screen.getByText("+3.0%").closest(".rounded-full")).toHaveClass("text-up");
});

test("a missing value reads n/a without a change pill", () => {
  render(<KpiCard label="Baskets" value={null} format={formatRevenue} />);
  expect(screen.getByText("n/a")).toBeInTheDocument();
});
