import { ChartCard } from "@/components/charts/ChartCard";
import { Waterfall } from "@/components/charts/Waterfall";
import type { Overview } from "@/lib/data/schemas";
import { formatRevenue } from "@/lib/format";

export function BridgeChart({ bridge }: { bridge: Overview["comparisons"][string]["bridge"] }) {
  const deltas = bridge.filter((s) => s.kind === "delta");
  const biggest = [...deltas].sort((a, b) => Math.abs(b.value) - Math.abs(a.value))[0];
  const first = bridge[0];
  const last = bridge.at(-1);
  return (
    <ChartCard
      title="What changed revenue"
      subtitle="From the base period to the current one; price and mix cannot be separated (no list prices)"
      summary={`Revenue went from ${formatRevenue(first?.value)} to ${formatRevenue(last?.value)}. The largest change was ${biggest?.step ?? "none"} at ${formatRevenue(biggest?.value)}.`}
      table={{
        columns: [{ key: "step", label: "Step" }, { key: "value", label: "Value", align: "right" }],
        rows: bridge.map((s) => ({ step: s.step, value: formatRevenue(s.value) })),
      }}
    >
      <Waterfall steps={bridge.map((s) => ({ label: s.step.replace(/ \(.+\)$/, ""), value: s.value, kind: s.kind }))} format={formatRevenue} />
    </ChartCard>
  );
}
