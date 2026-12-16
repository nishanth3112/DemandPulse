import { Area, AreaChart, CartesianGrid, Line, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartAnimation } from "@/components/charts/animation";
import { ChartCard } from "@/components/charts/ChartCard";
import { ChartTooltip } from "@/components/charts/ChartTooltip";
import { chartTheme } from "@/components/charts/theme";
import { SelectFilter } from "@/components/filters/SelectFilter";
import { EmptyState } from "@/components/states";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Manifest, Overview } from "@/lib/data/schemas";
import { formatRevenue } from "@/lib/format";
import { useOptionalParam, useParam } from "@/lib/url-state";
import { MEASURES, type Measure, weeklySeries } from "./model";

const monthYear = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

export function WeeklyRevenue({
  weekly,
  manifest,
  comparison,
}: {
  weekly: Overview["weekly"];
  manifest: Manifest;
  comparison: Manifest["comparisons"][number] | undefined;
}) {
  const animate = useChartAnimation();
  const [region, setRegion] = useOptionalParam("region", manifest.regions);
  const [format, setFormat] = useOptionalParam("format", manifest.formats);
  const [measure, setMeasure] = useParam<Measure>("measure", MEASURES, "revenue");
  const series = weeklySeries(weekly, { region, format, measure });
  const label = measure === "revenue" ? "Revenue" : "Baskets";
  const latest = series.at(-1);
  const startOf = (idx: number) => series.find((s) => s.week_idx === idx)?.week_start;
  return (
    <ChartCard
      title={`Weekly ${label.toLowerCase()}`}
      subtitle="With the 13-week average; shaded: the weeks being compared"
      summary={latest ? `${label} in the latest week was ${formatRevenue(latest.value)}${latest.rolling === null ? "" : `; the 13-week average was ${formatRevenue(latest.rolling)}`}.` : "No data."}
      actions={
        <>
          <SelectFilter label="Region" value={region} options={manifest.regions.map((r) => ({ value: r, label: r }))} onChange={setRegion} allLabel="All regions" />
          <SelectFilter label="Store format" value={format} options={manifest.formats.map((f) => ({ value: f, label: f }))} onChange={setFormat} allLabel="All formats" />
          <ToggleGroup type="single" value={measure} onValueChange={(v) => v && setMeasure(v as Measure)} aria-label="Measure" className="h-9">
            <ToggleGroupItem value="revenue" className="text-xs">Revenue</ToggleGroupItem>
            <ToggleGroupItem value="baskets" className="text-xs">Baskets</ToggleGroupItem>
          </ToggleGroup>
        </>
      }
      table={{
        columns: [{ key: "week", label: "Week starting" }, { key: "value", label: label, align: "right" }, { key: "rolling", label: "13-week average", align: "right" }],
        rows: series.map((s) => ({ week: s.week_start, value: formatRevenue(s.value), rolling: formatRevenue(s.rolling) })),
      }}
    >
      {series.length === 0 ? (
        <EmptyState title="No weeks match these filters" hint="Choose all regions or all formats." />
      ) : (
        <ResponsiveContainer width="100%" height={300} initialDimension={{ width: 800, height: 300 }}>
          <AreaChart data={series} margin={chartTheme.margin}>
            <defs>
              <linearGradient id="weekly-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.28} />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid {...chartTheme.grid} />
            {comparison && startOf(comparison.base_from) && startOf(comparison.base_to) ? (
              <ReferenceArea x1={startOf(comparison.base_from)} x2={startOf(comparison.base_to)} fill="var(--muted)" fillOpacity={0.08} ifOverflow="extendDomain" />
            ) : null}
            {comparison && startOf(comparison.current_from) && startOf(comparison.current_to) ? (
              <ReferenceArea x1={startOf(comparison.current_from)} x2={startOf(comparison.current_to)} fill="var(--accent)" fillOpacity={0.08} ifOverflow="extendDomain" />
            ) : null}
            <XAxis dataKey="week_start" {...chartTheme.axis} tickFormatter={monthYear} minTickGap={48} />
            <YAxis {...chartTheme.axis} domain={["auto", "auto"]} tickFormatter={formatRevenue} width={56} />
            <Tooltip cursor={chartTheme.tooltipCursor} content={<ChartTooltip format={formatRevenue} labelFormat={(l) => `Week of ${l}`} />} />
            <Area type="monotone" dataKey="value" name={label} stroke="var(--muted)" strokeOpacity={0.7} strokeWidth={1} fill="url(#weekly-fill)" isAnimationActive={animate} />
            <Line type="monotone" dataKey="rolling" name="13-week average" stroke="var(--accent)" strokeWidth={2.2} dot={false} isAnimationActive={animate} />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}
