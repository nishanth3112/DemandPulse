import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartAnimation } from "@/components/charts/animation";
import { ChartCard } from "@/components/charts/ChartCard";
import { ChartTooltip } from "@/components/charts/ChartTooltip";
import { chartTheme } from "@/components/charts/theme";
import { KpiCard } from "@/components/kpi/KpiCard";
import { EmptyState } from "@/components/states";
import { Slider } from "@/components/ui/slider";
import { formatPct, formatRevenue } from "@/lib/format";
import { customScenario, type RiskStore } from "./model";

const BARS = 15;
const MIN_STORES = 5;
const MAX_STORES = 50;
const DEFAULT_STORES = 20;

function Control({ label, value, text, ...slider }: { label: string; value: number; text: string; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between text-xs"><span className="text-muted">{label}</span><span className="font-medium tabular-nums">{text}</span></div>
      <Slider aria-label={label} value={[value]} min={slider.min} max={slider.max} step={slider.step} onValueChange={([v]) => v !== undefined && slider.onChange(v)} className="h-11 md:h-6" />
    </div>
  );
}

export function ScenarioPlanner({ rows }: { rows: RiskStore[] }) {
  const animate = useChartAnimation();
  const max = Math.min(MAX_STORES, rows.length);
  const [traffic, setTraffic] = useState(2);
  const [basket, setBasket] = useState(0);
  const [price, setPrice] = useState(0);
  const [count, setCount] = useState(Math.min(DEFAULT_STORES, rows.length));
  const n = Math.min(count, max);
  const { rows: out, totals } = customScenario(rows.slice(0, n).map((r) => ({ store_code: r.store_code, forecast: r.forecast, target: r.target })), traffic / 100, basket / 100, price / 100);
  const bars = out.slice(0, BARS).map((r) => ({ label: r.store_code, before: r.gap_before, after: r.gap_after }));
  const signed = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(1)}%`;
  return (
    <ChartCard
      title="Scenario planner"
      subtitle="Forecast gap before and after a what-if change in the drivers"
      summary={`Across the ${n} riskiest stores the gap moves from ${formatRevenue(totals.gap_before)} to ${formatRevenue(totals.gap_after)}; ${totals.stores_meeting_target} of ${n} meet target.`}
      table={{
        columns: [
          { key: "store", label: "Store" }, { key: "target", label: "Target", align: "right" }, { key: "forecast", label: "Forecast", align: "right" },
          { key: "scenario", label: "Scenario forecast", align: "right" }, { key: "before", label: "Gap before", align: "right" },
          { key: "after", label: "Gap after", align: "right" }, { key: "closed", label: "Gap closed", align: "right" },
        ],
        rows: out.map((r) => ({
          store: r.store_code, target: formatRevenue(r.target), forecast: formatRevenue(r.forecast), scenario: formatRevenue(r.scenario_forecast),
          before: formatRevenue(r.gap_before), after: formatRevenue(r.gap_after), closed: formatPct(r.gap_closed_share),
        })),
      }}
    >
      {rows.length === 0 ? (
        <EmptyState title="No stores to plan for" hint="Pick another origin or target." />
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-xs text-muted">Uses all stores at this origin and target; the region and format filters do not apply.</p>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Control label="Traffic" value={traffic} text={signed(traffic)} min={-10} max={10} step={0.5} onChange={setTraffic} />
            <Control label="Basket size" value={basket} text={signed(basket)} min={-10} max={10} step={0.5} onChange={setBasket} />
            <Control label="Price and mix" value={price} text={signed(price)} min={-10} max={10} step={0.5} onChange={setPrice} />
            {max > MIN_STORES ? <Control label="Riskiest stores" value={n} text={String(n)} min={MIN_STORES} max={max} step={1} onChange={setCount} /> : null}
          </div>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <KpiCard label="Gap before" value={totals.gap_before} format={formatRevenue} />
            <KpiCard label="Gap after" value={totals.gap_after} format={formatRevenue} />
            <KpiCard label="Share of gap closed" value={totals.gap_closed_share} format={(v) => formatPct(v)} />
            <KpiCard label="Stores meeting target" value={totals.stores_meeting_target} format={(v) => `${v ?? 0} of ${n}`} />
          </div>
          <ResponsiveContainer width="100%" height={280} initialDimension={{ width: 480, height: 280 }}>
            <BarChart data={bars} margin={chartTheme.margin}>
              <CartesianGrid {...chartTheme.grid} />
              <XAxis dataKey="label" {...chartTheme.axis} interval={0} angle={-35} textAnchor="end" height={70} tick={{ ...chartTheme.axis.tick, fontSize: 10 }} />
              <YAxis {...chartTheme.axis} tickFormatter={formatRevenue} width={48} />
              <Tooltip cursor={{ fill: "var(--chip)" }} content={<ChartTooltip format={formatRevenue} />} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="before" name="Gap before" fill={chartTheme.colors.muted} radius={[4, 4, 0, 0]} isAnimationActive={animate} />
              <Bar dataKey="after" name="Gap after" fill={chartTheme.colors.accent} radius={[4, 4, 0, 0]} isAnimationActive={animate} />
            </BarChart>
          </ResponsiveContainer>
          <p className="text-xs text-muted">
            What-if arithmetic on the forecasts of the riskiest stores: forecast × (1 + traffic) × (1 + basket size) × (1 + price/mix). It shows how big a change would be needed; it does not say any action can deliver it, or what it would cost.
          </p>
        </div>
      )}
    </ChartCard>
  );
}
