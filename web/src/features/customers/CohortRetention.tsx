import { ChartCard } from "@/components/charts/ChartCard";
import { Heatmap } from "@/components/charts/Heatmap";
import { sequentialColor } from "@/components/charts/scales";
import type { Customers } from "@/lib/data/schemas";
import { formatPct } from "@/lib/format";
import { retentionGrid } from "./model";

export function CohortRetention({ retention }: { retention: Customers["retention"] }) {
  const g = retentionGrid(retention);
  const rowLabel = (c: string) => `Cohort ${c}${g.baseline.has(Number(c)) ? " (baseline)" : ""}`;
  return (
    <ChartCard
      title="Cohort retention"
      subtitle="Share of each cohort still buying in later 4-week periods; cohort 1 mixes new and existing customers"
      summary={`Retention for ${g.cohorts.length} cohorts over ${g.periods.length} periods.`}
      table={{
        columns: [{ key: "c", label: "Cohort" }, { key: "p", label: "Period" }, { key: "r", label: "Retention", align: "right" }],
        rows: g.cohorts.flatMap((c) => g.periods.map((p) => ({ c: rowLabel(String(c)), p, r: formatPct(g.value(c, p)) }))),
      }}
    >
      <Heatmap
        label="Cohort retention heatmap"
        rows={g.cohorts.map(String)}
        cols={g.periods.map(String)}
        value={(c, p) => g.value(Number(c), Number(p))}
        color={sequentialColor}
        format={(v) => formatPct(v)}
        rowLabel={rowLabel}
        colLabel={(p) => `period ${p}`}
      />
    </ChartCard>
  );
}
