import { ChartCard } from "@/components/charts/ChartCard";
import { HBars } from "@/components/charts/HBars";
import type { Overview } from "@/lib/data/schemas";
import { formatNumber, formatPct } from "@/lib/format";

const pp = (v: number) => `${v > 0 ? "+" : ""}${formatNumber(v, 2)} pp`;

export function CategoryContribution({ categories }: { categories: Overview["comparisons"][string]["categories"] }) {
  const valued = categories
    .filter((r) => r.contribution_to_growth_pp !== null)
    .sort((a, b) => (a.contribution_to_growth_pp ?? 0) - (b.contribution_to_growth_pp ?? 0));
  const missing = categories.length - valued.length;
  const drag = valued[0];
  const lift = valued.at(-1);
  return (
    <ChartCard
      title="Categories pulling growth up and down"
      subtitle="Contribution to revenue growth in percentage points; categories are hierarchy codes (no product names)"
      summary={`${drag && lift ? `Biggest drag: ${drag.prod_code_30} (${pp(drag.contribution_to_growth_pp ?? 0)}). Biggest lift: ${lift.prod_code_30} (${pp(lift.contribution_to_growth_pp ?? 0)}).` : "No categories."}${missing ? ` ${missing} ${missing === 1 ? "category has" : "categories have"} no contribution value.` : ""}`}
      table={{
        columns: [{ key: "c", label: "Category" }, { key: "pp", label: "Contribution", align: "right" }, { key: "g", label: "Growth", align: "right" }, { key: "s", label: "Share", align: "right" }],
        rows: [...valued, ...categories.filter((r) => r.contribution_to_growth_pp === null)].map((r) => ({ c: r.prod_code_30, pp: r.contribution_to_growth_pp === null ? "n/a" : pp(r.contribution_to_growth_pp), g: formatPct(r.revenue_growth, { signed: true }), s: formatPct(r.current_share) })),
      }}
    >
      <HBars data={valued.map((r) => ({ label: r.prod_code_30, value: r.contribution_to_growth_pp ?? 0 }))} format={pp} signed />
    </ChartCard>
  );
}
