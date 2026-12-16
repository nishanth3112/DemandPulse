import { ChartCard } from "@/components/charts/ChartCard";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import type { Risk } from "@/lib/data/schemas";
import { formatPct, formatRevenue } from "@/lib/format";

const driver = (d: string | null) => (d ?? "none").replaceAll("_", " ");

export function Recommendations({ rows, origin, latestOrigin, primary, model, target, onOpen }: {
  rows: Risk["recommendations"]; origin: number; latestOrigin: number; primary: string; model: string; target: string;
  onOpen: (code: string) => void;
}) {
  const eligible = origin === latestOrigin && model === primary;
  const recs = eligible ? (rows ?? []).filter((r) => r.target_def === target).sort((a, b) => a.rank - b.rank) : [];
  return (
    <ChartCard
      title="Where to look first"
      subtitle="Ranked stores with the driver that explains the gap"
      summary={eligible ? `${recs.length} recommended stores for this target.` : "No recommendations are listed for this origin and model."}
      table={recs.length ? {
        columns: [
          { key: "rank", label: "Rank" }, { key: "store", label: "Store" }, { key: "gap", label: "Gap", align: "right" },
          { key: "p", label: "Probability", align: "right" }, { key: "driver", label: "Driver" }, { key: "evidence", label: "Evidence" },
        ],
        rows: recs.map((r) => ({ rank: r.rank, store: r.store_code, gap: formatRevenue(r.forecast_gap), p: formatPct(r.p_shortfall), driver: driver(r.dominant_driver), evidence: r.evidence })),
      } : undefined}
    >
      {!eligible ? (
        <EmptyState title="Recommendations are made only for the latest origin and the primary model." />
      ) : recs.length === 0 ? (
        <EmptyState title="No recommendations for this target" />
      ) : (
        <>
          <ul className="flex flex-col gap-2 md:hidden">
            {recs.map((r) => (
              <li key={r.rank} className="rounded-lg border border-line p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted">#{r.rank}</span>
                  <Button variant="link" className="h-11 px-0" aria-label={`Open ${r.store_code}`} onClick={() => onOpen(r.store_code)}>{r.store_code}</Button>
                </div>
                <dl className="grid grid-cols-3 gap-2 text-xs">
                  <div><dt className="text-muted">Gap</dt><dd className="tabular-nums">{formatRevenue(r.forecast_gap)}</dd></div>
                  <div><dt className="text-muted">Probability</dt><dd className="tabular-nums">{formatPct(r.p_shortfall)}</dd></div>
                  <div><dt className="text-muted">Driver</dt><dd>{driver(r.dominant_driver)}</dd></div>
                </dl>
                <p className="mt-2 text-xs">{r.evidence}</p>
              </li>
            ))}
          </ul>
          <div className="hidden max-h-[28rem] overflow-auto md:block">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-panel text-left text-xs text-muted">
                <tr>
                  <th className="py-2 pr-3 font-medium">Rank</th><th className="py-2 pr-3 font-medium">Store</th>
                  <th className="py-2 pr-3 text-right font-medium">Gap</th><th className="py-2 pr-3 text-right font-medium">Probability</th>
                  <th className="py-2 pr-3 font-medium">Driver</th><th className="py-2 font-medium">Evidence</th>
                </tr>
              </thead>
              <tbody>
                {recs.map((r) => (
                  <tr key={r.rank} className="border-t border-line align-top">
                    <td className="py-1.5 pr-3 tabular-nums">{r.rank}</td>
                    <td className="py-1.5 pr-3"><Button variant="link" className="h-auto p-0" aria-label={`Open ${r.store_code}`} onClick={() => onOpen(r.store_code)}>{r.store_code}</Button></td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{formatRevenue(r.forecast_gap)}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{formatPct(r.p_shortfall)}</td>
                    <td className="py-1.5 pr-3">{driver(r.dominant_driver)}</td>
                    <td className="py-1.5">{r.evidence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </ChartCard>
  );
}
