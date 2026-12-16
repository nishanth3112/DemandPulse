import { ChartCard } from "@/components/charts/ChartCard";
import { Heatmap } from "@/components/charts/Heatmap";
import { divergingColor } from "@/components/charts/scales";
import type { Overview } from "@/lib/data/schemas";
import { formatNumber } from "@/lib/format";

export function RegionMix({ mix }: { mix: Overview["comparisons"][string]["mix"] }) {
  const regions = [...new Set(mix.map((m) => m.store_region))].sort();
  const categories = [...new Set(mix.map((m) => m.prod_code_30))].sort();
  const cell = new Map(mix.map((m) => [`${m.store_region}|${m.prod_code_30}`, m.mix_index]));
  const value = (r: string, c: string) => cell.get(`${r}|${c}`) ?? null;
  const format = (v: number | null) => (v === null ? "n/a" : formatNumber(v, 0));
  const extremes = mix.filter((m) => m.mix_index !== null).sort((a, b) => (b.mix_index ?? 0) - (a.mix_index ?? 0));
  const hi = extremes[0];
  return (
    <ChartCard
      title="Regional category mix"
      subtitle="100 = the category's national share; teal over-indexes, red under-indexes"
      summary={hi ? `The strongest over-index is ${hi.prod_code_30} in ${hi.store_region} at ${format(hi.mix_index)}.` : "No mix data."}
      table={{
        columns: [{ key: "r", label: "Region" }, { key: "c", label: "Category" }, { key: "v", label: "Mix index", align: "right" }],
        rows: mix.map((m) => ({ r: m.store_region, c: m.prod_code_30, v: format(m.mix_index) })),
      }}
    >
      <Heatmap label="Regional category mix heatmap" rows={regions} cols={categories} value={value} color={(v) => divergingColor(v)} format={format} />
    </ChartCard>
  );
}
