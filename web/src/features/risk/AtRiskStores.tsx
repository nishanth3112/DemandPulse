import { ChartCard } from "@/components/charts/ChartCard";
import { HBars } from "@/components/charts/HBars";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { formatPct, formatRevenue } from "@/lib/format";
import type { RiskStore } from "./model";

const BARS = 15;
const TABLE_ROWS = 50;
const BUTTONS = 10;

export function AtRiskStores({ rows, onOpen }: { rows: RiskStore[]; onOpen: (code: string) => void }) {
  const below = rows.filter((r) => r.forecast_shortfall > 0);
  const bars = below.filter((r) => r.relative_gap !== null).slice(0, BARS).map((r) => ({ label: r.store_code, value: r.relative_gap as number }));
  const top = rows[0];
  return (
    <ChartCard
      title="Stores most at risk"
      subtitle="Largest forecast gap as a share of target"
      summary={top ? `${below.length} of ${rows.length} stores are forecast below target; the riskiest is ${top.store_code} (${formatPct(top.relative_gap)} of target).` : "No stores."}
      table={{
        columns: [
          { key: "store", label: "Store" }, { key: "region", label: "Region" }, { key: "format", label: "Format" },
          { key: "target", label: "Target", align: "right" }, { key: "forecast", label: "Forecast", align: "right" },
          { key: "shortfall", label: "Shortfall", align: "right" }, { key: "p", label: "Probability", align: "right" },
          { key: "missed", label: "Hindsight" },
        ],
        rows: rows.slice(0, TABLE_ROWS).map((r) => ({
          store: r.store_code, region: r.store_region, format: r.store_format, target: formatRevenue(r.target),
          forecast: formatRevenue(r.forecast), shortfall: formatRevenue(r.forecast_shortfall), p: formatPct(r.p_shortfall),
          missed: r.realised_miss ? "missed" : "met",
        })),
      }}
    >
      {bars.length === 0 ? (
        <EmptyState title="No stores are forecast below target" hint="Try another target, origin or model." />
      ) : (
        <>
          <HBars data={bars} format={(v) => formatPct(v, { decimals: 0 })} />
          <div className="mt-3 flex flex-wrap gap-2">
            {rows.slice(0, BUTTONS).map((r) => (
              <Button key={r.store_code} variant="outline" size="sm" className="h-11 text-xs md:h-8" aria-label={`Open ${r.store_code}`} onClick={() => onOpen(r.store_code)}>
                {r.store_code}
              </Button>
            ))}
          </div>
        </>
      )}
    </ChartCard>
  );
}
