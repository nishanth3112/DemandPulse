import { Bar, BarChart, CartesianGrid, Cell, ErrorBar, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartAnimation } from "@/components/charts/animation";
import { ChartCard } from "@/components/charts/ChartCard";
import { ChartTooltip } from "@/components/charts/ChartTooltip";
import { modelColor } from "@/components/charts/models";
import { chartTheme } from "@/components/charts/theme";
import { EmptyState } from "@/components/states";
import { formatPct } from "@/lib/format";
import type { RunData } from "./Leaderboard";
import { type Labels, labelOf } from "./model";

export function VsBaseline({ run, labels }: { run: RunData; labels: Labels }) {
  const animate = useChartAnimation();
  const rows = [...run.vs_baseline].sort((a, b) => b.improvement - a.improvement);
  const best = rows[0];
  const data = rows.map((r) => ({ ...r, label: labelOf(labels, r.model), err: [r.improvement - r.ci_low, r.ci_high - r.improvement] }));
  return (
    <ChartCard
      title="Improvement over seasonal naive"
      subtitle="Cut in error with a 95% interval; positive is better"
      summary={best ? `${labelOf(labels, best.model)} beats seasonal naive by ${formatPct(best.improvement)} (95% interval ${formatPct(best.ci_low)} to ${formatPct(best.ci_high)}).` : "No data."}
      table={{
        columns: [
          { key: "model", label: "Model" }, { key: "imp", label: "Improvement", align: "right" }, { key: "lo", label: "CI low", align: "right" },
          { key: "hi", label: "CI high", align: "right" }, { key: "win", label: "Win rate", align: "right" }, { key: "dist", label: "Distinguishable" },
        ],
        rows: rows.map((r) => ({
          model: labelOf(labels, r.model), imp: formatPct(r.improvement), lo: formatPct(r.ci_low), hi: formatPct(r.ci_high),
          win: formatPct(r.win_rate), dist: r.distinguishable ? "Yes" : "No",
        })),
      }}
    >
      {data.length === 0 ? (
        <EmptyState title="No baseline comparison for this run" />
      ) : (
        <ResponsiveContainer width="100%" height={300} initialDimension={{ width: 800, height: 300 }}>
          <BarChart data={data} margin={chartTheme.margin}>
            <CartesianGrid {...chartTheme.grid} />
            <XAxis dataKey="label" {...chartTheme.axis} interval={0} />
            <YAxis {...chartTheme.axis} tickFormatter={(v: number) => formatPct(v, { decimals: 0 })} width={44} />
            <ReferenceLine y={0} stroke="var(--muted)" />
            <Tooltip cursor={{ fill: "var(--chip)" }} content={<ChartTooltip format={(v) => formatPct(v)} />} />
            <Bar dataKey="improvement" name="Improvement" radius={[4, 4, 0, 0]} isAnimationActive={animate}>
              {data.map((d) => <Cell key={d.model} fill={modelColor(d.model)} />)}
              <ErrorBar dataKey="err" stroke="var(--foreground)" strokeWidth={1.5} isAnimationActive={animate} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}
