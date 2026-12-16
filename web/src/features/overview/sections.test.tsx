import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { CategoryContribution } from "./CategoryContribution";
import { RegionGrowth } from "./RegionGrowth";

const cat = (code: string, pp: number | null) => ({ prod_code_30: code, revenue_growth: 0.01, current_share: 0.1, contribution_to_growth_pp: pp });
const region = (name: string, g: number | null) => ({
  store_region: name, stores_current: 3, lfl_stores: g === null ? 0 : 3, current_revenue: 1000,
  revenue_growth: 0.02, lfl_revenue_growth: g, basket_growth: 0.01, current_avg_basket_value: 20,
});

test("categories: a null contribution is n/a, not zero, and is left out of the drag/lift summary", async () => {
  render(
    <MemoryRouter>
      <CategoryContribution categories={[cat("NUL", null), cat("LOW", -0.5), cat("HIGH", 0.8)]} />
    </MemoryRouter>,
  );
  const summary = screen.getByText(/Biggest drag/);
  expect(summary).toHaveTextContent("LOW");
  expect(summary).toHaveTextContent("HIGH");
  expect(summary).not.toHaveTextContent("NUL (");
  expect(summary).toHaveTextContent("1 category has no contribution value.");
  await userEvent.click(screen.getByRole("switch", { name: "View as table" }));
  const row = screen.getByRole("row", { name: /NUL/ });
  expect(row).toHaveTextContent("n/a");
  expect(screen.getAllByRole("row").at(-1)).toHaveTextContent("NUL");
});

test("regions: a region with no like-for-like stores is n/a in the table and excluded from the summary", async () => {
  render(
    <MemoryRouter>
      <RegionGrowth regions={[region("E01", 0.05), region("E02", -0.02), region("E03", null)]} />
    </MemoryRouter>,
  );
  const summary = screen.getByText(/grew most/);
  expect(summary).toHaveTextContent("E01");
  expect(summary).toHaveTextContent("E02");
  expect(summary).not.toHaveTextContent("E03");
  expect(summary).toHaveTextContent("1 region has no like-for-like stores.");
  await userEvent.click(screen.getByRole("switch", { name: "View as table" }));
  expect(screen.getByRole("row", { name: /E03/ })).toHaveTextContent("n/a");
});
