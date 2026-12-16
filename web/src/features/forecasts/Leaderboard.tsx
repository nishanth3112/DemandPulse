import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartAnimation } from "@/components/charts/animation";
import { ChartCard } from "@/components/charts/ChartCard";
import { ChartTooltip } from "@/components/charts/ChartTooltip";
import { modelColor } from "@/components/charts/models";
import { chartTheme } from "@/components/charts/theme";
import { EmptyState } from "@/components/states";
import type { Forecasts } from "@/lib/data/schemas";
import { formatNumber, formatPct } from "@/lib/format";

import { type Labels, labelOf } from "./model";

export type RunData = Forecasts["runs"][string];

export function Leaderboard({ run, labels }: { run: RunData; labels: Labels }) {
  const animate = useChartAnimation();
  const rows = [...run.leaderboard].sort((a, b) => a.wape - b.wape);
  const best = rows[0];
  const naive = rows.find((r) => r.model === "seasonal_naive");
  const data = rows.map((r) => ({ model: r.model, label: labelOf(labels, r.model), wape: r.wape }));
  return (
    <ChartCard
      title="Forecast error by model"
      subtitle="WAPE across all scored series; lower is better"
      summary={best ? `${labelOf(labels, best.model)} has the lowest error at ${formatPct(best.wape)}${naive ? `; seasonal naive is at ${formatPct(naive.wape)}` : ""}.` : "No data."}
      table={{
        columns: [{ key: "model", label: "Model" }, { key: "wape", label: "WAPE", align: "right" }, { key: "bias", label: "Bias", align: "right" }, { key: "mase", label: "MASE", align: "right" }],
        rows: rows.map((r) => ({ model: labelOf(labels, r.model), wape: formatPct(r.wape), bias: formatPct(r.bias), mase: formatNumber(r.mase_mean) })),
      }}
    >
      {rows.length === 0 ? <EmptyState title="No models scored for this run" /> : (
      <ResponsiveContainer width="100%" height={300} initialDimension={{ width: 480, height: 300 }}>
        <BarChart data={data} margin={chartTheme.margin}>
          <CartesianGrid {...chartTheme.grid} />
          <XAxis dataKey="label" {...chartTheme.axis} interval={0} tick={{ ...chartTheme.axis.tick, fontSize: 10 }} />
          <YAxis {...chartTheme.axis} domain={[0, "auto"]} tickFormatter={(v: number) => formatPct(v, { decimals: 0 })} width={44} />
          <Tooltip cursor={{ fill: "var(--chip)" }} content={<ChartTooltip format={(v) => formatPct(v)} />} />
          <Bar dataKey="wape" name="WAPE" radius={[4, 4, 0, 0]} isAnimationActive={animate}>
            {data.map((d) => <Cell key={d.model} fill={modelColor(d.model)} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      )}
    </ChartCard>
  );
}
