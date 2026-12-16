import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartAnimation } from "./animation";
import { chartTheme } from "./theme";
import { type WaterfallBar, type WaterfallStep, waterfallBars } from "./waterfall-bars";

const TONE = { total: chartTheme.colors.muted, up: chartTheme.colors.up, down: chartTheme.colors.down } as const;

export function Waterfall({ steps, format, height = 280 }: { steps: WaterfallStep[]; format: (v: number) => string; height?: number }) {
  const animate = useChartAnimation();
  const bars = waterfallBars(steps);
  // The changes are small next to the totals, so the axis starts just below the lowest point.
  const lows = bars.filter((b) => b.tone !== "total").map((b) => b.low);
  const highs = bars.map((b) => b.high);
  const floor = Math.min(...lows, ...highs);
  const ceiling = Math.max(...highs);
  const pad = (ceiling - floor) * 0.15 || Math.abs(ceiling) * 0.01;
  const data = bars.map((b) => ({ ...b, range: [b.tone === "total" ? floor - pad : b.low, b.high] }));
  return (
    <ResponsiveContainer width="100%" height={height} initialDimension={{ width: 640, height }}>
      <BarChart data={data} margin={chartTheme.margin}>
        <CartesianGrid {...chartTheme.grid} />
        <XAxis dataKey="label" {...chartTheme.axis} interval={0} angle={-20} textAnchor="end" height={56} />
        <YAxis {...chartTheme.axis} domain={[floor - pad, ceiling + pad]} tickFormatter={format} width={64} allowDataOverflow />
        <Tooltip
          cursor={{ fill: "var(--chip)" }}
          content={({ active, payload }) =>
            active && payload?.[0] ? (
              <div className="card-surface px-3 py-2 text-xs">
                <div className="font-medium">{(payload[0].payload as WaterfallBar).label}</div>
                <div className="tabular-nums">{format((payload[0].payload as WaterfallBar).value)}</div>
              </div>
            ) : null
          }
        />
        <Bar dataKey="range" radius={[4, 4, 4, 4]} isAnimationActive={animate}>
          {data.map((b) => (
            <Cell key={b.label} fill={TONE[b.tone]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
