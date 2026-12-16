import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartAnimation } from "@/components/charts/animation";
import { ChartCard } from "@/components/charts/ChartCard";
import { ChartTooltip } from "@/components/charts/ChartTooltip";
import { modelColor } from "@/components/charts/models";
import { chartTheme } from "@/components/charts/theme";
import { SelectFilter } from "@/components/filters/SelectFilter";
import { EmptyState } from "@/components/states";
import type { Risk } from "@/lib/data/schemas";
import { formatNumber, formatPct } from "@/lib/format";
import { useParam } from "@/lib/url-state";
import { GRAINS, K_FRACTIONS, rankingRows } from "./model";

const K_LABELS: Record<string, string> = { "0.05": "Top 5%", "0.1": "Top 10%", "0.2": "Top 20%" };
const SELECT = "h-11 w-full text-xs data-[size=default]:h-11 md:h-9 md:w-[140px] md:data-[size=default]:h-9";

export function RankingQuality({ ranking, target }: { ranking: Risk["ranking"]; target: string }) {
  const animate = useChartAnimation();
  const [grain, setGrain] = useParam("grain", GRAINS, "store");
  const [k, setK] = useParam("k", K_FRACTIONS, "0.1");
  const rows = rankingRows(ranking, grain, target, Number(k));
  const plotted = rows.filter((r) => r.score === "relative_gap" || r.model === "random");
  const bars = plotted.map((r) => ({ model: r.model, label: r.model_label, precision: r.precision }));
  const best = plotted.filter((r) => r.score === "relative_gap").reduce<(typeof rows)[number] | undefined>((a, r) => (!a || r.precision > a.precision ? r : a), undefined);
  const random = rows.find((r) => r.model === "random");
  return (
    <ChartCard
      title="How well the ranking works"
      subtitle={`Precision of the ${K_LABELS[k]?.toLowerCase()} of stores flagged`}
      summary={best ? `${best.model_label} ranked by ${best.score_label} reaches ${formatPct(best.precision)} precision${random ? `; random picking reaches ${formatPct(random.precision)}` : ""}.` : "No ranking results."}
      table={{
        columns: [
          { key: "model", label: "Model" }, { key: "score", label: "Score" }, { key: "precision", label: "Precision", align: "right" },
          { key: "recall", label: "Recall", align: "right" }, { key: "lift", label: "Lift", align: "right" },
          { key: "capture", label: "Capture", align: "right" }, { key: "base", label: "Base rate", align: "right" },
        ],
        rows: rows.map((r) => ({
          model: r.model_label, score: r.score_label, precision: formatPct(r.precision), recall: formatPct(r.recall),
          lift: formatNumber(r.lift), capture: formatPct(r.capture), base: formatPct(r.base_rate),
        })),
      }}
      actions={
        <>
          <SelectFilter label="Grain" value={grain} options={GRAINS.map((g) => ({ value: g, label: g }))} onChange={(v) => v && setGrain(v as (typeof GRAINS)[number])} className={SELECT} />
          <SelectFilter label="Share flagged" value={k} options={K_FRACTIONS.map((f) => ({ value: f, label: K_LABELS[f] ?? f }))} onChange={(v) => v && setK(v as (typeof K_FRACTIONS)[number])} className={SELECT} />
        </>
      }
    >
      {bars.length === 0 ? (
        <EmptyState title="No ranking results for this selection" />
      ) : (
        <ResponsiveContainer width="100%" height={260} initialDimension={{ width: 480, height: 260 }}>
          <BarChart data={bars} margin={chartTheme.margin}>
            <CartesianGrid {...chartTheme.grid} />
            <XAxis dataKey="label" {...chartTheme.axis} interval={0} tick={{ ...chartTheme.axis.tick, fontSize: 10 }} />
            <YAxis {...chartTheme.axis} domain={[0, 1]} tickFormatter={(v: number) => formatPct(v, { decimals: 0 })} width={44} />
            <Tooltip cursor={{ fill: "var(--chip)" }} content={<ChartTooltip format={(v) => formatPct(v)} />} />
            <Bar dataKey="precision" name="Precision" radius={[4, 4, 0, 0]} isAnimationActive={animate}>
              {bars.map((d) => <Cell key={d.model} fill={modelColor(d.model)} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
      <p className="mt-2 text-xs text-muted">Precision is the share of flagged stores that missed. Recall is the share of all missing stores that were flagged.</p>
    </ChartCard>
  );
}
