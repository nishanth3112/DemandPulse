import { RiseItem, Rise } from "@/components/motion";
import { KpiCard } from "@/components/kpi/KpiCard";
import type { Overview } from "@/lib/data/schemas";
import { formatCount, formatNumber, formatPct, formatRevenue } from "@/lib/format";
import { kpiSparks } from "./model";

export function OverviewKpis({ kpis, weekly }: { kpis: Overview["comparisons"][string]["kpis"]; weekly: Overview["weekly"] }) {
  const sparks = kpiSparks(weekly);
  const cards = [
    { label: "Revenue", value: kpis.revenue, format: formatRevenue, delta: { value: kpis.revenue_growth }, spark: sparks.revenue },
    {
      label: "Like-for-like growth",
      value: kpis.lfl_revenue_growth,
      format: (v: number | null) => formatPct(v, { signed: true }),
      delta: { value: null, label: `${formatCount(kpis.lfl_stores)} comparable stores` },
      hint: "Stores trading in both periods only",
    },
    { label: "Baskets", value: kpis.baskets, format: formatRevenue, delta: { value: kpis.basket_growth }, spark: sparks.baskets },
    {
      label: "Average basket",
      value: kpis.avg_basket_value,
      format: (v: number | null) => formatNumber(v),
      delta: { value: kpis.avg_basket_value_growth },
      spark: sparks.avgBasket,
    },
    { label: "Stores trading", value: kpis.stores, format: formatCount, spark: sparks.stores },
  ];
  return (
    <Rise className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      {cards.map((c) => (
        <RiseItem key={c.label} className="last:col-span-2 md:last:col-span-1">
          <KpiCard {...c} />
        </RiseItem>
      ))}
    </Rise>
  );
}
