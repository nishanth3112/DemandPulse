import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartAnimation } from "@/components/charts/animation";
import { ChartCard } from "@/components/charts/ChartCard";
import { ChartTooltip } from "@/components/charts/ChartTooltip";
import { chartTheme } from "@/components/charts/theme";
import type { Overview } from "@/lib/data/schemas";
import { formatPct } from "@/lib/format";
import { useOptionalParam } from "@/lib/url-state";
import { missionLabel, missionShares } from "./model";

const TYPE_COLORS = ["var(--accent)", "color-mix(in oklab, var(--accent) 55%, var(--panel))", "var(--muted)", "color-mix(in oklab, var(--muted) 45%, var(--panel))"];

export function BasketMissions({ missions, formats }: { missions: Overview["missions"]; formats: string[] }) {
  const animate = useChartAnimation();
  const [format] = useOptionalParam("format", formats);
  const shares = missionShares(missions, format);
  const types = [...new Set(shares.map((s) => s.type))].sort();
  const byMission = new Map<string, Record<string, number | string>>();
  for (const s of shares) {
    const row = byMission.get(s.mission) ?? { mission: missionLabel(s.mission) };
    row[missionLabel(s.type)] = s.share;
    byMission.set(s.mission, row);
  }
  const data = [...byMission.values()];
  return (
    <ChartCard
      title="Basket missions"
      subtitle={`Share of revenue by dominant mission and basket type${format ? ` (format ${format})` : ""}; sampled weeks`}
      summary={`Revenue split by basket mission${format ? ` for format ${format}` : ""}.`}
      table={{
        columns: [{ key: "m", label: "Mission" }, { key: "t", label: "Basket type" }, { key: "s", label: "Share", align: "right" }],
        rows: shares.map((s) => ({ m: missionLabel(s.mission), t: missionLabel(s.type), s: formatPct(s.share) })),
      }}
    >
      <ResponsiveContainer width="100%" height={260} initialDimension={{ width: 480, height: 260 }}>
        <BarChart data={data} layout="vertical" margin={{ ...chartTheme.margin, left: 8 }}>
          <CartesianGrid {...chartTheme.grid} horizontal={false} vertical />
          <XAxis type="number" {...chartTheme.axis} tickFormatter={(v: number) => formatPct(v, { decimals: 0 })} />
          <YAxis type="category" dataKey="mission" {...chartTheme.axis} width={88} />
          <Tooltip cursor={{ fill: "var(--chip)" }} content={<ChartTooltip format={(v) => formatPct(v)} />} />
          <Legend wrapperStyle={{ fontSize: 11, color: "var(--muted)" }} />
          {types.map((t, i) => (
            <Bar key={t} dataKey={missionLabel(t)} stackId="m" fill={TYPE_COLORS[i % TYPE_COLORS.length]} isAnimationActive={animate} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
