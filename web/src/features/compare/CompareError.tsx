import { ChartCard } from "@/components/charts/ChartCard";
import { HBars } from "@/components/charts/HBars";
import { storeRank } from "@/features/stores/model";
import type { Forecasts } from "@/lib/data/schemas";
import { formatPct } from "@/lib/format";

type Props = {
  codes: string[];
  colors: string[];
  ranks: Forecasts["runs"][string]["store_ranks"];
  origin: number | undefined;
  model: string;
  modelLabel: string;
};

export function CompareError({ codes, colors, ranks, origin, model, modelLabel }: Props) {
  const rows = codes.map((code, i) => ({ code, color: colors[i] ?? "", score: origin === undefined ? null : storeRank(ranks, origin, model, code) }));
  const scored = rows.flatMap((r) => (r.score ? [{ ...r, score: r.score }] : []));
  const best = [...scored].sort((a, b) => a.score.wape - b.score.wape)[0];
  const unscored = rows.filter((r) => !r.score);
  return (
    <ChartCard
      title="Forecast error"
      subtitle={`WAPE at origin ${origin ?? "n/a"}, ${modelLabel}; lower is better`}
      summary={best ? `${best.code} had the lowest forecast error (${formatPct(best.score.wape)}).` : "No forecast scores for these stores."}
      table={{
        columns: [{ key: "store", label: "Store" }, { key: "wape", label: "WAPE", align: "right" }, { key: "rank", label: "Rank", align: "right" }],
        rows: scored.map((r) => ({ store: r.code, wape: formatPct(r.score.wape), rank: `${r.score.rank} of ${r.score.of}` })),
      }}
    >
      {scored.length ? <HBars data={scored.map((r) => ({ label: r.code, value: r.score.wape }))} colors={scored.map((r) => r.color)} format={(v) => formatPct(v)} /> : <p className="py-6 text-center text-sm text-muted">No forecast scores for these stores.</p>}
      {unscored.map((r) => <p key={r.code} className="mt-1 text-xs text-muted">{r.code}: no forecast score</p>)}
    </ChartCard>
  );
}
