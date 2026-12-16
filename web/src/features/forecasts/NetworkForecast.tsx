import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartAnimation } from "@/components/charts/animation";
import { ChartCard } from "@/components/charts/ChartCard";
import { ChartTooltip } from "@/components/charts/ChartTooltip";
import { modelColor } from "@/components/charts/models";
import { chartTheme } from "@/components/charts/theme";
import { SelectFilter } from "@/components/filters/SelectFilter";
import { EmptyState } from "@/components/states";
import { formatPct, formatRevenue } from "@/lib/format";
import { useParam } from "@/lib/url-state";
import type { RunData } from "./Leaderboard";
import { type Labels, labelOf, networkSeries, ORIGIN_SELECT, type Point, shortDate, wapeOf } from "./model";

export function ForecastLines({ data, models, labels, emphasis }: { data: Point[]; models: string[]; labels: Labels; emphasis?: string }) {
  const animate = useChartAnimation();
  return (
    <ResponsiveContainer width="100%" height={300} initialDimension={{ width: 800, height: 300 }}>
      <LineChart data={data} margin={chartTheme.margin}>
        <CartesianGrid {...chartTheme.grid} />
        <XAxis dataKey="week_start" {...chartTheme.axis} tickFormatter={shortDate} minTickGap={32} />
        <YAxis {...chartTheme.axis} domain={["auto", "auto"]} tickFormatter={formatRevenue} width={56} />
        <Tooltip cursor={chartTheme.tooltipCursor} content={<ChartTooltip format={formatRevenue} labelFormat={(l) => `Week of ${l}`} />} />
        <Line type="monotone" dataKey="actual" name="Actual" stroke="var(--foreground)" strokeWidth={2.2} dot={false} isAnimationActive={animate} />
        {models.map((m) => (
          <Line key={m} type="monotone" dataKey={m} name={labelOf(labels, m)} stroke={modelColor(m)} strokeWidth={m === emphasis ? 2.6 : 1.4} strokeDasharray={m === emphasis ? undefined : "5 4"} dot={false} isAnimationActive={animate} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function NetworkForecast({ run, origins, labels }: { run: RunData; runId: string; origins: number[]; labels: Labels }) {
  const [origin, setOrigin] = useParam("origin", origins.map(String), String(origins.at(-1)));
  const models = run.leaderboard.map((r) => r.model).filter((m) => run.network.some((r) => r.model === m));
  const data = networkSeries(run.network, Number(origin), models);
  return (
    <ChartCard
      title="Network forecast vs actual"
      subtitle="Weekly revenue summed across all stores, over the 13 weeks after the origin"
      summary={data.length ? `Network error over the 13 weeks: ${models.map((m) => `${labelOf(labels, m)} ${formatPct(wapeOf(data, m))}`).join("; ")}.` : "No data."}
      actions={<SelectFilter label="Forecast origin" value={origin} options={origins.map((o) => ({ value: String(o), label: `Origin week ${o}` }))} onChange={(v) => v && setOrigin(v)} className={ORIGIN_SELECT} />}
      table={{
        columns: [{ key: "week", label: "Week starting" }, { key: "actual", label: "Actual", align: "right" }, ...models.map((m) => ({ key: m, label: labelOf(labels, m), align: "right" as const }))],
        rows: data.map((p) => ({ week: p.week_start, actual: formatRevenue(p.actual), ...Object.fromEntries(models.map((m) => [m, formatRevenue(p[m] as number | undefined)])) })),
      }}
    >
      {data.length === 0 ? <EmptyState title="No network forecast at this origin" /> : <ForecastLines data={data} models={models} labels={labels} />}
    </ChartCard>
  );
}
