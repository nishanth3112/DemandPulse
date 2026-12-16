import { X } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { PhoneComparisonPicker } from "@/components/layout/ComparisonPicker";
import { Rise, RiseItem } from "@/components/motion";
import { EmptyState, ErrorCard, LoadingCard, QueryView } from "@/components/states";
import { CompareError } from "@/features/compare/CompareError";
import { CompareTrend } from "@/features/compare/CompareTrend";
import { COMPARE_COLORS, MAX_COMPARE } from "@/features/compare/model";
import { SideBySide } from "@/features/compare/SideBySide";
import { StorePicker } from "@/features/compare/StorePicker";
import { DRAWER_RUN } from "@/features/stores/constants";
import { storeRank } from "@/features/stores/model";
import { useCompareSet } from "@/lib/compare";
import { useComparison } from "@/lib/comparison";
import { useManifest, usePage, useStoreFile } from "@/lib/data/queries";
import type { StoreFile } from "@/lib/data/schemas";
import { useStoreDrawer } from "@/lib/store-drawer";

export default function ComparePage() {
  const manifest = useManifest().data;
  const forecasts = usePage("forecasts");
  const { id, window: comparison } = useComparison();
  const { selected, add, remove } = useCompareSet();
  const { open } = useStoreDrawer();
  // The hook is called a fixed four times so the hook count never changes as the selection changes.
  const queries = [useStoreFile(selected[0] ?? null), useStoreFile(selected[1] ?? null), useStoreFile(selected[2] ?? null), useStoreFile(selected[3] ?? null)].slice(0, selected.length);
  const files = queries.flatMap((q) => (q.data ? [q.data] : []));
  const failed = queries.find((q) => q.isError);
  const primary = manifest?.risk.primary_model ?? "ensemble";
  const origin = manifest?.runs.find((r) => r.id === DRAWER_RUN)?.origins.at(-1);
  const cards = files.map((f) => f.scorecard.find((r) => r.comparison === id) ?? null);
  const ranks = forecasts.data?.runs[DRAWER_RUN]?.store_ranks ?? [];
  const wapes = selected.map((c) => (origin === undefined ? null : (storeRank(ranks, origin, primary, c)?.wape ?? null)));
  const meta = (code: string) => manifest?.stores.find((s) => s.store_code === code);

  const chips = selected.length ? (
    <ul className="mb-4 flex flex-wrap gap-2">
      {selected.map((code, i) => (
        <li key={code} className="card-surface flex items-center gap-2 py-1 pr-1 pl-3 text-sm">
          <span aria-hidden className="size-2.5 rounded-full" style={{ background: COMPARE_COLORS[i] }} />
          <button type="button" className="min-h-11 font-medium md:min-h-8" onClick={() => open(code)}>{code}</button>
          <span className="text-xs text-muted">{meta(code)?.store_region} · {meta(code)?.store_format}</span>
          <button type="button" aria-label={`Remove ${code}`} className="inline-flex size-11 items-center justify-center rounded-md hover:bg-chip md:size-8" onClick={() => remove(code)}>
            <X className="size-4" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  ) : null;

  let body;
  if (selected.length < 2) {
    body = <EmptyState title="Pick at least two stores" hint={'Add stores here, from the command palette, or with "Add to comparison" in any store\'s drawer.'} />;
  } else if (failed?.error) {
    body = <ErrorCard error={failed.error} onRetry={() => void failed.refetch()} />;
  } else if (files.length < selected.length) {
    body = <LoadingCard height={360} />;
  } else {
    const order = (f: StoreFile) => f.profile.store_code;
    body = (
      <Rise className="flex flex-col gap-4">
        <RiseItem><SideBySide codes={files.map(order)} cards={cards} wapes={wapes} regions={files.map((f) => f.profile.store_region)} windowLabel={comparison?.label ?? ""} /></RiseItem>
        <RiseItem className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <div className="min-w-0 xl:col-span-2"><CompareTrend files={files} colors={COMPARE_COLORS} window={comparison} /></div>
          <div className="min-w-0">
            <QueryView query={forecasts} loading={<LoadingCard height={240} />}>
              {(f) => (
                <CompareError codes={selected} colors={COMPARE_COLORS} ranks={f.runs[DRAWER_RUN]?.store_ranks ?? []} origin={origin} model={primary} modelLabel={manifest?.models.find((m) => m.id === primary)?.label ?? primary} />
              )}
            </QueryView>
          </div>
        </RiseItem>
      </Rise>
    );
  }
  return (
    <>
      <PageHeader title="Compare stores" subtitle="Two to four stores side by side" actions={<><StorePicker exclude={selected} onPick={add} disabled={selected.length >= MAX_COMPARE} /><PhoneComparisonPicker /></>} />
      {chips}
      {body}
    </>
  );
}
