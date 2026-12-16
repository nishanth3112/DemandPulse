import { ChartCard } from "@/components/charts/ChartCard";
import { HBars } from "@/components/charts/HBars";
import type { Overview } from "@/lib/data/schemas";
import { formatPct, formatRevenue } from "@/lib/format";

export function RegionGrowth({ regions }: { regions: Overview["comparisons"][string]["regions"] }) {
  const rows = [...regions].filter((r) => r.lfl_revenue_growth !== null).sort((a, b) => (b.lfl_revenue_growth ?? 0) - (a.lfl_revenue_growth ?? 0));
  const missing = regions.length - rows.length;
  const top = rows[0];
  const bottom = rows.at(-1);
  return (
    <ChartCard
      title="Like-for-like growth by region"
      subtitle="Stores trading in both periods"
      summary={`${top && bottom ? `${top.store_region} grew most (${formatPct(top.lfl_revenue_growth, { signed: true })}); ${bottom.store_region} least (${formatPct(bottom.lfl_revenue_growth, { signed: true })}).` : "No regions."}${missing ? ` ${missing} ${missing === 1 ? "region has" : "regions have"} no like-for-like stores.` : ""}`}
      table={{
        columns: [{ key: "r", label: "Region" }, { key: "g", label: "LFL growth", align: "right" }, { key: "rev", label: "Revenue", align: "right" }],
        rows: [...rows, ...regions.filter((r) => r.lfl_revenue_growth === null)].map((r) => ({ r: r.store_region, g: r.lfl_revenue_growth === null ? "n/a" : formatPct(r.lfl_revenue_growth, { signed: true }), rev: formatRevenue(r.current_revenue) })),
      }}
    >
      <HBars data={rows.map((r) => ({ label: r.store_region, value: r.lfl_revenue_growth ?? 0 }))} format={(v) => formatPct(v, { signed: true })} signed />
    </ChartCard>
  );
}
