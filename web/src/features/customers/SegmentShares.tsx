import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartAnimation } from "@/components/charts/animation";
import { ChartCard } from "@/components/charts/ChartCard";
import { ChartTooltip } from "@/components/charts/ChartTooltip";
import { chartTheme } from "@/components/charts/theme";
import type { Customers } from "@/lib/data/schemas";
import { formatCount, formatNumber, formatPct } from "@/lib/format";
import { useIsPhone } from "@/lib/media";
import { topSegment } from "./model";

export function SegmentShares({ segments }: { segments: Customers["segments"] }) {
  const animate = useChartAnimation();
  const phone = useIsPhone();
  const top = topSegment(segments);
  const data = segments.map((s) => ({ segment: s.rfm_segment, "Share of customers": s.customer_share, "Share of revenue": s.revenue_share }));
  const height = phone ? Math.max(300, data.length * 52) : 300;
  return (
    <ChartCard
      title="Customers and revenue by segment"
      subtitle="Segments run from best to worst; a few segments carry most of the revenue"
      summary={top ? `${top.rfm_segment} are ${formatPct(top.customer_share)} of customers but ${formatPct(top.revenue_share)} of revenue.` : "No segment data."}
      table={{
        columns: [
          { key: "s", label: "Segment" },
          { key: "c", label: "Customers", align: "right" },
          { key: "cs", label: "Customer share", align: "right" },
          { key: "rs", label: "Revenue share", align: "right" },
          { key: "b", label: "Avg baskets", align: "right" },
          { key: "r", label: "Avg revenue", align: "right" },
          { key: "w", label: "Avg recency (weeks)", align: "right" },
        ],
        rows: segments.map((s) => ({
          s: s.rfm_segment,
          c: formatCount(s.customers),
          cs: formatPct(s.customer_share),
          rs: formatPct(s.revenue_share),
          b: formatNumber(s.avg_baskets, 1),
          r: formatNumber(s.avg_revenue),
          w: formatNumber(s.avg_recency_weeks, 1),
        })),
      }}
    >
      <ResponsiveContainer width="100%" height={height} initialDimension={{ width: 480, height }}>
        <BarChart data={data} layout={phone ? "vertical" : undefined} margin={chartTheme.margin}>
          {phone ? <CartesianGrid {...chartTheme.grid} horizontal={false} /> : <CartesianGrid {...chartTheme.grid} vertical={false} />}
          {phone ? (
            <XAxis type="number" {...chartTheme.axis} tickFormatter={(v: number) => formatPct(v, { decimals: 0 })} />
          ) : (
            <XAxis dataKey="segment" {...chartTheme.axis} interval={0} />
          )}
          {phone ? (
            <YAxis type="category" dataKey="segment" {...chartTheme.axis} width={112} interval={0} />
          ) : (
            <YAxis {...chartTheme.axis} tickFormatter={(v: number) => formatPct(v, { decimals: 0 })} />
          )}
          <Tooltip cursor={{ fill: "var(--chip)" }} content={<ChartTooltip format={(v) => formatPct(v)} />} />
          <Legend wrapperStyle={{ fontSize: 11, color: "var(--muted)" }} />
          <Bar dataKey="Share of customers" fill="var(--muted)" isAnimationActive={animate} />
          <Bar dataKey="Share of revenue" fill="var(--accent)" isAnimationActive={animate} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
