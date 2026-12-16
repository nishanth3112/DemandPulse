import { PageHeader } from "@/components/layout/AppShell";
import { KpiCard } from "@/components/kpi/KpiCard";
import { SelectFilter } from "@/components/filters/SelectFilter";
import { Rise, RiseItem } from "@/components/motion";
import { EmptyState, LoadingCard, QueryView } from "@/components/states";
import { AtRiskStores } from "@/features/risk/AtRiskStores";
import { ClassifierVerdict } from "@/features/risk/ClassifierVerdict";
import { filterRiskStores, riskHeadline } from "@/features/risk/model";
import { RankingQuality } from "@/features/risk/RankingQuality";
import { Recommendations } from "@/features/risk/Recommendations";
import { RiskNotes } from "@/features/risk/RiskNotes";
import { ScenarioPlanner } from "@/features/risk/ScenarioPlanner";
import { useManifest, usePage } from "@/lib/data/queries";
import { formatCount, formatPct, formatRevenue } from "@/lib/format";
import { useStoreDrawer } from "@/lib/store-drawer";
import { useOptionalParam, useParam } from "@/lib/url-state";

const SELECT = "h-11 w-full text-xs data-[size=default]:h-11 md:h-9 md:w-[190px] md:data-[size=default]:h-9";

export default function RiskPage() {
  const manifest = useManifest();
  const risk = usePage("risk");
  return (
    <>
      <PageHeader title="Revenue risk" subtitle="Which stores were likely to miss a revenue target, and how well that ranking held up" />
      <QueryView query={manifest} loading={<LoadingCard height={120} />}>
        {(m) => (
          <QueryView query={risk} loading={<LoadingCard height={420} />}>
            {(r) => <RiskBody m={m} r={r} />}
          </QueryView>
        )}
      </QueryView>
    </>
  );
}

function RiskBody({ m, r }: { m: NonNullable<ReturnType<typeof useManifest>["data"]>; r: NonNullable<ReturnType<typeof usePage<"risk">>["data"]> }) {
  const targets = m.risk.targets.map((t) => t.id);
  const origins = m.risk.origins.map(String);
  const latest = Math.max(...m.risk.origins);
  const models = m.risk.models.map((x) => x.id);
  const [target, setTarget] = useParam("target", targets, targets[0] ?? "");
  const [origin, setOrigin] = useParam("origin", origins, String(latest));
  const [model, setModel] = useParam("model", models, models.includes(m.risk.primary_model) ? m.risk.primary_model : (models[0] ?? ""));
  const [region, setRegion] = useOptionalParam("region", m.regions);
  const [format, setFormat] = useOptionalParam("format", m.formats);
  const { open } = useStoreDrawer();
  const origins_ = r.targets[target]?.origins[origin];
  const selected = origins_?.models[model];
  const planner = origins_?.models[m.risk.primary_model]?.stores ?? [];
  const shown = selected ? filterRiskStores(selected.stores, region, format) : [];
  // Unfiltered, show the exported headline as is; a test keeps riskHeadline equal to it.
  const headline = selected && region === null && format === null ? selected.headline : riskHeadline(shown);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 md:flex md:flex-wrap">
        <SelectFilter label="Target" value={target} options={m.risk.targets.map((t) => ({ value: t.id, label: t.label }))} onChange={(v) => v && setTarget(v)} className={SELECT} />
        <SelectFilter label="Forecast origin" value={origin} options={origins.map((o) => ({ value: o, label: `Origin week ${o}` }))} onChange={(v) => v && setOrigin(v)} className={SELECT} />
        <SelectFilter label="Model" value={model} options={m.risk.models.map((x) => ({ value: x.id, label: x.label }))} onChange={(v) => v && setModel(v)} className={SELECT} />
        <SelectFilter label="Region" value={region} allLabel="All regions" options={m.regions.map((x) => ({ value: x, label: x }))} onChange={setRegion} className={SELECT} />
        <SelectFilter label="Format" value={format} allLabel="All formats" options={m.formats.map((x) => ({ value: x, label: x }))} onChange={setFormat} className={SELECT} />
      </div>
      <RiskNotes />
      {!selected ? (
        <EmptyState title="No risk estimates for this selection" hint="Pick another origin or model." />
      ) : (
        <>
          <Rise className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <RiseItem><KpiCard label="Stores scored" value={headline.stores} format={formatCount} /></RiseItem>
            <RiseItem><KpiCard label="Forecast below target" value={headline.forecast_below_target} format={formatCount} /></RiseItem>
            <RiseItem><KpiCard label="Expected revenue below target" value={headline.revenue_at_risk} format={formatRevenue} /></RiseItem>
            <RiseItem><KpiCard label="Missed in hindsight" value={headline.missed_in_hindsight} format={(v) => formatPct(v)} /></RiseItem>
          </Rise>
          <div className="grid gap-4 xl:grid-cols-2">
            <AtRiskStores rows={shown} onOpen={open} />
            <Recommendations rows={r.recommendations} origin={Number(origin)} model={model} target={target} onOpen={open} />
          </div>
        </>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        <RankingQuality ranking={r.ranking} target={target} />
        <ClassifierVerdict classifier={r.classifier} target={target} />
      </div>
      <ScenarioPlanner key={`${target}-${origin}`} rows={planner} />
    </div>
  );
}
