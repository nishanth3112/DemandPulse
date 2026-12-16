import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartAnimation } from "@/components/charts/animation";
import { ChartCard } from "@/components/charts/ChartCard";
import { ChartTooltip } from "@/components/charts/ChartTooltip";
import { modelColor } from "@/components/charts/models";
import { chartTheme } from "@/components/charts/theme";
import { EmptyState } from "@/components/states";
import { formatPct } from "@/lib/format";
import type { RunData } from "./Leaderboard";
import { HORIZON_ORDER, type Labels, grouped, labelOf } from "./model";

type Row = Record<string, string | number>;

function GroupedBars({ title, subtitle, by, byLabel, rows, run, labels }: {
  title: string; subtitle: string; by: string; byLabel: string; rows: Row[]; run: RunData; labels: Labels;
}) {
  const animate = useChartAnimation();
  const models = [...run.leaderboard].sort((a, b) => a.wape - b.wape).map((r) => r.model);
  const present = models.filter((m) => rows.some((r) => typeof r[m] === "number"));
  const best = (r: Row) => present.filter((m) => typeof r[m] === "number").sort((a, b) => Number(r[a]) - Number(r[b]))[0];
  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      summary={rows.length ? rows.map((r) => `${r[by]}: ${best(r) ? `${labelOf(labels, best(r)!)} is lowest at ${formatPct(Number(r[best(r)!]))}` : "no data"}`).join("; ") + "." : "No data."}
      table={{
        columns: [{ key: by, label: byLabel }, ...present.map((m) => ({ key: m, label: labelOf(labels, m), align: "right" as const }))],
        rows: rows.map((r) => ({ [by]: r[by], ...Object.fromEntries(present.map((m) => [m, typeof r[m] === "number" ? formatPct(Number(r[m])) : "n/a"])) })),
      }}
    >
      {rows.length === 0 ? (
        <EmptyState title="No scores for this run" />
      ) : (
        <ResponsiveContainer width="100%" height={300} initialDimension={{ width: 480, height: 300 }}>
          <BarChart data={rows} margin={chartTheme.margin}>
            <CartesianGrid {...chartTheme.grid} />
            <XAxis dataKey={by} {...chartTheme.axis} interval={0} tick={{ ...chartTheme.axis.tick, fontSize: 10 }} />
            <YAxis {...chartTheme.axis} domain={[0, "auto"]} tickFormatter={(v: number) => formatPct(v, { decimals: 0 })} width={44} />
            <Tooltip cursor={{ fill: "var(--chip)" }} content={<ChartTooltip format={(v) => formatPct(v)} />} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            {present.map((m) => (
              <Bar key={m} dataKey={m} name={labelOf(labels, m)} fill={modelColor(m)} radius={[3, 3, 0, 0]} isAnimationActive={animate} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

export function ByLevel({ run, labels }: { run: RunData; labels: Labels }) {
  const models = run.leaderboard.map((r) => r.model);
  const rankIn = (o: string[], v: unknown) => { const i = o.indexOf(String(v)); return i < 0 ? o.length : i; };
  const order = ["Series (store x category)", "Store", "Category", "Network"];
  const rows = grouped(run.levels, "level", models).sort((a, b) => rankIn(order, a.level) - rankIn(order, b.level));
  return <GroupedBars title="Error by aggregation level" subtitle="Errors shrink as forecasts are summed up" by="level" byLabel="Level" rows={rows} run={run} labels={labels} />;
}

export function ByHorizon({ run, labels }: { run: RunData; labels: Labels }) {
  const models = run.leaderboard.map((r) => r.model);
  const rows = grouped(run.horizon, "horizon_bucket", models).sort((a, b) => HORIZON_ORDER.indexOf(String(a.horizon_bucket)) - HORIZON_ORDER.indexOf(String(b.horizon_bucket)));
  return <GroupedBars title="Error by horizon" subtitle="How far ahead the forecast looks" by="horizon_bucket" byLabel="Horizon" rows={rows} run={run} labels={labels} />;
}

export function ByFormat({ run, labels }: { run: RunData; labels: Labels }) {
  const models = run.leaderboard.map((r) => r.model);
  return <GroupedBars title="Error by store format" subtitle="Scored separately for each format" by="store_format" byLabel="Store format" rows={grouped(run.format, "store_format", models)} run={run} labels={labels} />;
}
