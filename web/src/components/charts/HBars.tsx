import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartAnimation } from "./animation";
import { ChartTooltip } from "./ChartTooltip";
import { chartTheme } from "./theme";

/** Horizontal bars; with `signed`, bars below zero are red and above are green. */
export function HBars({
  data,
  format,
  signed = false,
  rowHeight = 26,
  colors,
}: {
  data: { label: string; value: number }[];
  format: (v: number) => string;
  signed?: boolean;
  rowHeight?: number;
  /** Per-bar fill by position; overrides the default and signed colours. */
  colors?: string[];
}) {
  const animate = useChartAnimation();
  const height = Math.max(120, data.length * rowHeight + 40);
  return (
    <ResponsiveContainer width="100%" height={height} initialDimension={{ width: 480, height }}>
      <BarChart data={data} layout="vertical" margin={{ ...chartTheme.margin, left: 8 }}>
        <CartesianGrid {...chartTheme.grid} horizontal={false} vertical />
        <XAxis type="number" {...chartTheme.axis} tickFormatter={format} />
        <YAxis type="category" dataKey="label" {...chartTheme.axis} width={72} />
        {signed ? <ReferenceLine x={0} stroke="var(--muted)" /> : null}
        <Tooltip cursor={{ fill: "var(--chip)" }} content={<ChartTooltip format={format} />} />
        <Bar dataKey="value" name="Value" radius={[0, 4, 4, 0]} isAnimationActive={animate}>
          {data.map((d, i) => (
            <Cell key={d.label} fill={colors?.[i] ?? (signed ? (d.value < 0 ? chartTheme.colors.down : chartTheme.colors.up) : chartTheme.colors.accent)} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
