import { PageHeader } from "@/components/layout/AppShell";
import { Rise, RiseItem } from "@/components/motion";
import { KpiCard } from "@/components/kpi/KpiCard";
import { EmptyState, LoadingCard, QueryView } from "@/components/states";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ByFormat, ByHorizon, ByLevel } from "@/features/forecasts/AccuracyBreakdown";
import { Leaderboard } from "@/features/forecasts/Leaderboard";
import { NetworkForecast } from "@/features/forecasts/NetworkForecast";
import { StoreExplorer } from "@/features/forecasts/StoreExplorer";
import { VsBaseline } from "@/features/forecasts/VsBaseline";
import { bestModel, cutVsNaive } from "@/features/forecasts/model";
import { useManifest, usePage } from "@/lib/data/queries";
import { formatCount, formatPct } from "@/lib/format";
import { useParam } from "@/lib/url-state";

const RUN_LABELS: Record<string, string> = { main: "Main run", robustness: "Robustness run" };

export default function ForecastsPage() {
  const manifest = useManifest();
  const forecasts = usePage("forecasts");
  const runIds = manifest.data?.runs.map((r) => r.id) ?? ["main"];
  const [runId, setRunId] = useParam("run", runIds, runIds.includes("main") ? "main" : (runIds[0] ?? "main"));
  return (
    <>
      <PageHeader
        title="Forecast accuracy"
        subtitle="13-week forecasts scored on history they had not seen (rolling origins)"
        actions={
          <ToggleGroup type="single" value={runId} onValueChange={(v) => v && setRunId(v)} aria-label="Backtest run" className="h-11 md:h-9">
            {runIds.map((id) => <ToggleGroupItem key={id} value={id} className="h-11 text-xs md:h-9">{RUN_LABELS[id] ?? id}</ToggleGroupItem>)}
          </ToggleGroup>
        }
      />
      <QueryView query={manifest} loading={<LoadingCard height={120} />}>
        {(m) => (
          <QueryView query={forecasts} loading={<LoadingCard height={420} />}>
            {(f) => {
              const run = f.runs[runId];
              const origins = m.runs.find((r) => r.id === runId)?.origins ?? [];
              if (!run || !origins.length) return <EmptyState title="No forecast results for this run" />;
              const labels = Object.fromEntries(m.models.map((x) => [x.id, x.label]));
              const best = bestModel(run.leaderboard);
              const cut = cutVsNaive(run.leaderboard);
              const stores = m.stores.map((s) => s.store_code);
              return (
                <div className="flex flex-col gap-4">
                  <Rise className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                    <RiseItem><KpiCard label="Best model WAPE" value={best?.wape ?? null} format={(v) => formatPct(v)} delta={{ value: null, label: best ? (labels[best.model] ?? best.model) : undefined }} /></RiseItem>
                    <RiseItem><KpiCard label="Cut vs seasonal naive" value={cut} format={(v) => formatPct(v, { signed: true })} /></RiseItem>
                    <RiseItem><KpiCard label="Series scored" value={best?.series ?? null} format={formatCount} /></RiseItem>
                    <RiseItem>
                      <div className="card-surface flex h-full flex-col justify-between gap-2 p-4">
                        <div className="text-xs font-medium text-muted">Origins</div>
                        <div className="text-2xl font-semibold tracking-tight tabular-nums break-words">{origins.join(", ")}</div>
                        <div className="min-h-5" />
                        <div className="h-7" />
                      </div>
                    </RiseItem>
                  </Rise>
                  <Rise className="flex flex-col gap-4">
                    <RiseItem className="grid gap-4 xl:grid-cols-2">
                      <Leaderboard run={run} labels={labels} />
                      <ByLevel run={run} labels={labels} />
                    </RiseItem>
                    <RiseItem className="grid gap-4 xl:grid-cols-2">
                      <ByHorizon run={run} labels={labels} />
                      <ByFormat run={run} labels={labels} />
                    </RiseItem>
                    <RiseItem><VsBaseline run={run} labels={labels} /></RiseItem>
                    <RiseItem><NetworkForecast run={run} runId={runId} origins={origins} labels={labels} /></RiseItem>
                    <RiseItem><StoreExplorer run={run} runId={runId} origins={origins} labels={labels} stores={stores} primary={m.risk.primary_model} /></RiseItem>
                  </Rise>
                  <p className="text-xs text-muted">
                    Accuracy comes from historical backtests: each model forecast 13 weeks from several past weeks and was scored against what happened. The two ensembles were chosen after seeing these results, so they are not independently validated.
                  </p>
                </div>
              );
            }}
          </QueryView>
        )}
      </QueryView>
    </>
  );
}
