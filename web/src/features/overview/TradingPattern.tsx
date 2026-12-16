import { ChartCard } from "@/components/charts/ChartCard";
import { Heatmap } from "@/components/charts/Heatmap";
import { sequentialColor } from "@/components/charts/scales";
import { SelectFilter } from "@/components/filters/SelectFilter";
import type { Manifest, Overview } from "@/lib/data/schemas";
import { formatPct } from "@/lib/format";
import { useParam } from "@/lib/url-state";
import { tradingMatrix } from "./model";

export function TradingPattern({ trading, manifest }: { trading: Overview["trading"]; manifest: Manifest }) {
  const [format, setFormat] = useParam("tradingFormat", manifest.formats, manifest.formats[0] ?? "LS");
  const m = tradingMatrix(trading, format);
  const value = (d: string, h: string) => m.value(Number(d), Number(h));
  return (
    <ChartCard
      title="When customers shop"
      subtitle="Share of the format's revenue by weekday (1 = first day of the week) and hour"
      summary={`Trading pattern for format ${format}; the busiest weekday-and-hour slot holds ${formatPct(m.max)} of its revenue.`}
      table={{
        columns: [{ key: "d", label: "Weekday" }, { key: "h", label: "Hour" }, { key: "s", label: "Share", align: "right" }],
        rows: m.weekdays.flatMap((d) => m.hours.map((h) => ({ d: `Day ${d}`, h: `${h}:00`, s: m.value(d, h) === null ? "n/a" : formatPct(m.value(d, h)) }))),
      }}
      actions={<SelectFilter label="Store format" value={format} options={manifest.formats.map((f) => ({ value: f, label: f }))} onChange={(v) => v && setFormat(v)} />}
    >
      <Heatmap
        label="When customers shop heatmap"
        rows={m.weekdays.map(String)}
        cols={m.hours.map(String)}
        value={value}
        color={(v) => sequentialColor(v === null || m.max === 0 ? null : v / m.max)}
        format={(v) => formatPct(v)}
        rowLabel={(d) => `Day ${d}`}
        colLabel={(h) => `${h}:00`}
      />
    </ChartCard>
  );
}
