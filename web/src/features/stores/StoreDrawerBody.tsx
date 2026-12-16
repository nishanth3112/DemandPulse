import { ArrowUpRight, GitCompareArrows } from "lucide-react";
import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useLocation, useNavigate } from "react-router";
import { ChartCard } from "@/components/charts/ChartCard";
import { ChartTooltip } from "@/components/charts/ChartTooltip";
import { useChartAnimation } from "@/components/charts/animation";
import { modelColor } from "@/components/charts/models";
import { chartTheme } from "@/components/charts/theme";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { useComparison, useWithWindow } from "@/lib/comparison";
import { useManifest, usePage } from "@/lib/data/queries";
import type { StoreFile } from "@/lib/data/schemas";
import { formatNumber, formatPct, formatRevenue } from "@/lib/format";
import { DRAWER_RUN } from "./constants";
import { latestForecast, riskStatus, storeRank } from "./model";

export default function StoreDrawerBody({ file }: { file: StoreFile }) {
  const manifest = useManifest().data;
  const forecasts = usePage("forecasts").data;
  const { id: comparisonId, window: comparison } = useComparison();
  const navigate = useNavigate();
  const location = useLocation();
  const link = useWithWindow();
  const animate = useChartAnimation();
  const { profile } = file;
  const card = file.scorecard.find((s) => s.comparison === comparisonId);
  const primary = manifest?.risk.primary_model ?? "ensemble";
  const target = manifest?.risk.targets[0]?.id ?? "flat_yoy";
  const targetLabel = manifest?.risk.targets[0]?.label ?? target;
  const riskOrigin = manifest?.risk.origins.at(-1);
  const latest = latestForecast(file, DRAWER_RUN, primary);
  const rank = latest && forecasts ? storeRank(forecasts.runs[DRAWER_RUN]?.store_ranks ?? [], latest.origin, primary, profile.store_code) : null;
  const wape = rank?.wape ?? latest?.wape ?? null;
  const risk = riskOrigin === undefined ? null : riskStatus(file, primary, riskOrigin, target);
  const startOf = (idx: number) => file.weekly.find((w) => w.week_idx === idx)?.week_start;
  const addToComparison = () => {
    // Only the compare page carries a selection; elsewhere a comparison starts from this store.
    const current = location.pathname === "/compare" ? (new URLSearchParams(location.search).get("stores")?.split(",").filter(Boolean) ?? []) : [];
    const next = [...new Set([...current, profile.store_code])].slice(-4);
    navigate(link(`/compare?stores=${next.join(",")}`));
  };
  return (
    <div className="mt-1 flex flex-col gap-4">
      {card ? (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            ["Revenue", formatRevenue(card.current_revenue)],
            ["Growth", formatPct(card.revenue_growth, { signed: true })],
            ["Average basket", formatNumber(card.current_avg_basket_value)],
            ["Index vs format", card.revenue_index_vs_format === null ? "n/a" : formatNumber(card.revenue_index_vs_format, 0)],
            ["Rank in region", card.revenue_rank_in_region === null ? "n/a" : `${card.revenue_rank_in_region} of ${card.trading_stores_in_region ?? "n/a"}`],
            ["Loyalty share", formatPct(card.current_loyalty_share)],
          ].map(([label, value]) => (
            <div key={label} className="card-surface p-3">
              <dt className="text-[11px] text-muted">{label}</dt>
              <dd className="mt-1 text-base font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <EmptyState title="No scorecard for this window" hint="The store may not have traded in it." />
      )}

      <ChartCard
        title="Weekly revenue"
        subtitle="All weeks; shaded: the weeks being compared"
        summary={`Weekly revenue over ${file.weekly.length} weeks; the latest week was ${formatRevenue(file.weekly.at(-1)?.revenue)}.`}
        table={{ columns: [{ key: "w", label: "Week starting" }, { key: "r", label: "Revenue", align: "right" }], rows: file.weekly.map((w) => ({ w: w.week_start, r: formatRevenue(w.revenue) })) }}
      >
        <ResponsiveContainer width="100%" height={200} initialDimension={{ width: 520, height: 200 }}>
          <LineChart data={file.weekly} margin={chartTheme.margin}>
            <CartesianGrid {...chartTheme.grid} />
            {comparison && startOf(comparison.current_from) && startOf(comparison.current_to) ? (
              <ReferenceArea x1={startOf(comparison.current_from)} x2={startOf(comparison.current_to)} fill="var(--accent)" fillOpacity={0.08} />
            ) : null}
            <XAxis dataKey="week_start" {...chartTheme.axis} minTickGap={48} />
            <YAxis {...chartTheme.axis} domain={["auto", "auto"]} tickFormatter={formatRevenue} width={52} />
            <Tooltip cursor={chartTheme.tooltipCursor} content={<ChartTooltip format={formatRevenue} />} />
            <Line type="monotone" dataKey="revenue" name="Revenue" stroke="var(--accent)" strokeWidth={2} dot={false} isAnimationActive={animate} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      {latest ? (
        <ChartCard
          title="Latest forecast"
          subtitle={`Main run, origin week ${latest.origin}, ${manifest?.models.find((m) => m.id === primary)?.label ?? primary}`}
          summary={`Forecast error (WAPE) ${formatPct(wape)}${rank ? `, rank ${rank.rank} of ${rank.of} stores` : ""}.`}
          table={{
            columns: [{ key: "w", label: "Week" }, { key: "a", label: "Actual", align: "right" }, { key: "f", label: "Forecast", align: "right" }],
            rows: latest.rows.map((r) => ({ w: r.week_start, a: formatRevenue(r.actual), f: formatRevenue(r.forecast) })),
          }}
          actions={<span className="text-xs text-muted">WAPE {formatPct(wape)}{rank ? ` · ${rank.rank} of ${rank.of} stores` : ""}</span>}
        >
          <ResponsiveContainer width="100%" height={180} initialDimension={{ width: 520, height: 180 }}>
            <LineChart data={latest.rows} margin={chartTheme.margin}>
              <CartesianGrid {...chartTheme.grid} />
              <XAxis dataKey="week_start" {...chartTheme.axis} minTickGap={40} />
              <YAxis {...chartTheme.axis} domain={["auto", "auto"]} tickFormatter={formatRevenue} width={52} />
              <Tooltip cursor={chartTheme.tooltipCursor} content={<ChartTooltip format={formatRevenue} />} />
              <Line dataKey="actual" name="Actual" stroke="var(--foreground)" strokeWidth={2} dot={false} isAnimationActive={animate} />
              <Line dataKey="forecast" name="Forecast" stroke={modelColor(primary)} strokeWidth={2} strokeDasharray="4 3" dot={false} isAnimationActive={animate} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      ) : null}

      <section className="card-surface p-4" aria-label="Revenue risk">
        <h3 className="text-sm font-semibold">Revenue risk</h3>
        {riskOrigin === undefined ? null : (
          <p className="mt-0.5 text-xs text-muted">Target: {targetLabel} (hypothetical) · origin week {riskOrigin}</p>
        )}
        {risk ? (
          <p className="mt-1 text-sm text-muted">
            {risk.forecast_shortfall > 0 ? (
              <>Forecast below target by <b className="text-foreground">{formatRevenue(risk.forecast_shortfall)}</b> ({formatPct(risk.relative_gap)} of target)</>
            ) : (
              <>Forecast at or above target</>
            )}
            {risk.p_shortfall !== null ? <> · shortfall probability {formatPct(risk.p_shortfall)}</> : null}
            {" · "}in hindsight it {risk.realised_miss ? "missed" : "met"} the target.
          </p>
        ) : (
          <p className="mt-1 text-sm text-muted">No risk estimate for this store at the latest origin.</p>
        )}
      </section>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className="h-11 md:h-9" onClick={addToComparison}>
          <GitCompareArrows className="size-4" aria-hidden /> Add to comparison
        </Button>
        <Button variant="outline" className="h-11 md:h-9" onClick={() => navigate(link(`/forecasts?explore=${profile.store_code}`))}>
          <ArrowUpRight className="size-4" aria-hidden /> Open in forecasts
        </Button>
      </div>
    </div>
  );
}
