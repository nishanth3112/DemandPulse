import { ChartCard } from "@/components/charts/ChartCard";
import { SelectFilter } from "@/components/filters/SelectFilter";
import { Button } from "@/components/ui/button";
import { EmptyState, LoadingCard, QueryView } from "@/components/states";
import { storeRank } from "@/features/stores/model";
import { useStoreFile } from "@/lib/data/queries";
import { formatPct, formatRevenue } from "@/lib/format";
import { useStoreDrawer } from "@/lib/store-drawer";
import { useParam } from "@/lib/url-state";
import type { RunData } from "./Leaderboard";
import { ForecastLines } from "./NetworkForecast";
import { type Labels, labelOf, ORIGIN_SELECT, storeSeries, wapeOf } from "./model";

export function StoreExplorer({ run, runId, origins, labels, stores, primary }: {
  run: RunData; runId: string; origins: number[]; labels: Labels; stores: string[]; primary: string;
}) {
  const [code, setCode] = useParam("explore", stores, stores[0] ?? "");
  const [origin, setOrigin] = useParam("origin", origins.map(String), String(origins.at(-1)));
  const modelIds = run.leaderboard.map((r) => r.model);
  const [model, setModel] = useParam("model", modelIds, modelIds.includes(primary) ? primary : (modelIds[0] ?? primary));
  const { open } = useStoreDrawer();
  const file = useStoreFile(code || null);
  const present = file.data ? modelIds.filter((m) => file.data.forecasts.some((r) => r.run === runId && r.model === m)) : [];
  const data = file.data ? storeSeries(file.data, runId, Number(origin), present) : [];
  const shown = present.includes(model) ? model : present.includes(primary) ? primary : (present[0] ?? model);
  const rank = storeRank(run.store_ranks, Number(origin), shown, code);
  const naive = wapeOf(data, "seasonal_naive");
  const wape = wapeOf(data, shown);
  const summary = data.length
    ? [
        `${code} at origin week ${origin}:`,
        wape !== null && `${labelOf(labels, shown)} WAPE ${formatPct(wape)}${rank ? `, rank ${rank.rank} of ${rank.of}` : ""};`,
        naive !== null && `seasonal naive WAPE ${formatPct(naive)}.`,
      ].filter(Boolean).join(" ")
    : `No forecasts for ${code || "any store"} at origin week ${origin}.`;
  return (
    <ChartCard
      title="Store explorer"
      subtitle={rank ? `${code}: ${labelOf(labels, shown)} WAPE ${formatPct(rank.wape)}, rank ${rank.rank} of ${rank.of}` : code || "No stores"}
      summary={summary}
      table={data.length ? {
        columns: [{ key: "week", label: "Week starting" }, { key: "actual", label: "Actual", align: "right" }, ...present.map((m) => ({ key: m, label: labelOf(labels, m), align: "right" as const }))],
        rows: data.map((p) => ({ week: p.week_start, actual: formatRevenue(p.actual), ...Object.fromEntries(present.map((m) => [m, formatRevenue(p[m] as number | undefined)])) })),
      } : undefined}
      actions={
        <>
          <SelectFilter label="Store" value={code} options={stores.map((s) => ({ value: s, label: s }))} onChange={(v) => v && setCode(v)} className={ORIGIN_SELECT} />
          <SelectFilter label="Forecast origin" value={origin} options={origins.map((o) => ({ value: String(o), label: `Origin week ${o}` }))} onChange={(v) => v && setOrigin(v)} className={ORIGIN_SELECT} />
          <SelectFilter label="Model" value={shown} options={present.map((m) => ({ value: m, label: labelOf(labels, m) }))} onChange={(v) => v && setModel(v)} className={ORIGIN_SELECT} />
          <Button variant="outline" size="sm" className="h-11 md:h-9" onClick={() => open(code)} disabled={!code}>Store details</Button>
        </>
      }
    >
      {!code ? (
        <EmptyState title="No stores to explore" />
      ) : (
        <QueryView query={file} loading={<LoadingCard height={300} />}>
          {() =>
            data.length ? (
              <>
                <ForecastLines data={data} models={present} labels={labels} emphasis={shown} />
                <p className="mt-2 text-xs text-muted">Latest actual week: {formatRevenue(data.at(-1)?.actual)}</p>
              </>
            ) : (
              <EmptyState title={`No forecasts for this store at origin week ${origin}`} hint="Choose another origin or store." />
            )
          }
        </QueryView>
      )}
    </ChartCard>
  );
}
