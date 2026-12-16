import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartAnimation } from "@/components/charts/animation";
import { ChartCard } from "@/components/charts/ChartCard";
import { ChartTooltip } from "@/components/charts/ChartTooltip";
import { chartTheme } from "@/components/charts/theme";
import { shortDate } from "@/features/forecasts/model";
import type { StoreFile } from "@/lib/data/schemas";
import { formatRevenue } from "@/lib/format";
import { mergeWeekly } from "./model";

export function CompareTrend({ files, colors, window }: { files: StoreFile[]; colors: string[]; window: { current_from: number; current_to: number } | undefined }) {
  const animate = useChartAnimation();
  const data = mergeWeekly(files);
  const codes = files.map((f) => f.profile.store_code);
  const startOf = (idx: number | undefined) => data.find((d) => d.week_idx === idx)?.week_start;
  const from = startOf(window?.current_from);
  const to = startOf(window?.current_to);
  const totals = files
    .map((f) => ({ code: f.profile.store_code, total: f.weekly.reduce((s, w) => s + w.revenue, 0) }))
    .sort((a, b) => b.total - a.total);
  const top = totals[0];
  const bottom = totals.at(-1);
  return (
    <ChartCard
      title="Weekly revenue"
      subtitle="Each store's weekly revenue; shaded: the current comparison weeks"
      summary={top && bottom ? `Over the weeks shown, ${top.code} had the most revenue (${formatRevenue(top.total)}) and ${bottom.code} the least (${formatRevenue(bottom.total)}).` : "No data."}
      table={{
        columns: [{ key: "week", label: "Week starting" }, ...codes.map((c) => ({ key: c, label: c, align: "right" as const }))],
        rows: data.map((d) => ({ week: d.week_start, ...Object.fromEntries(codes.map((c) => [c, formatRevenue(d[c] as number | undefined)])) })),
      }}
    >
      <ResponsiveContainer width="100%" height={300} initialDimension={{ width: 800, height: 300 }}>
        <LineChart data={data} margin={chartTheme.margin}>
          <CartesianGrid {...chartTheme.grid} />
          {from && to ? <ReferenceArea x1={from} x2={to} fill="var(--accent)" fillOpacity={0.08} /> : null}
          <XAxis dataKey="week_start" {...chartTheme.axis} tickFormatter={shortDate} minTickGap={32} />
          <YAxis {...chartTheme.axis} domain={["auto", "auto"]} tickFormatter={formatRevenue} width={56} />
          <Tooltip cursor={chartTheme.tooltipCursor} content={<ChartTooltip format={formatRevenue} labelFormat={(l) => `Week of ${l}`} />} />
          {codes.map((c, i) => (
            <Line key={c} type="monotone" dataKey={c} name={c} stroke={colors[i]} strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={animate} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
