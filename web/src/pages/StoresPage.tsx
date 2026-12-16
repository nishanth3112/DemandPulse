import { SelectFilter } from "@/components/filters/SelectFilter";
import { PageHeader } from "@/components/layout/AppShell";
import { PhoneComparisonPicker } from "@/components/layout/ComparisonPicker";
import { EmptyState, LoadingCard, QueryView } from "@/components/states";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ScorecardTable } from "@/features/stores/ScorecardTable";
import { filterScorecard, SORT_KEYS, type SortKey, sortScorecard } from "@/features/stores/model";
import { useComparison } from "@/lib/comparison";
import { useManifest, usePage } from "@/lib/data/queries";
import { useStoreDrawer } from "@/lib/store-drawer";
import { useOptionalParam, useParam } from "@/lib/url-state";
import { useSearchParams } from "react-router";

const SELECT = "w-[150px] text-xs data-[size=default]:h-11 md:data-[size=default]:h-9";
const DIRS = ["asc", "desc"] as const;

export default function StoresPage() {
  const manifest = useManifest();
  const stores = usePage("stores");
  const { id, window: comparison } = useComparison();
  const { open } = useStoreDrawer();
  const regions = manifest.data?.regions ?? [];
  const formats = manifest.data?.formats ?? [];
  const [region, setRegion] = useOptionalParam("region", regions);
  const [format, setFormat] = useOptionalParam("format", formats);
  const [lfl, setLfl] = useParam("lfl", ["0", "1"] as const, "0");
  const [sort, setSort] = useParam<SortKey>("sort", SORT_KEYS, "revenue_growth");
  const [dir, setDir] = useParam("dir", DIRS, "asc");
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const setQ = (text: string) =>
    setParams((prev) => {
      const out = new URLSearchParams(prev);
      if (text) out.set("q", text);
      else out.delete("q");
      return out;
    }, { replace: true });
  const onSort = (key: SortKey) => {
    if (key === sort) setDir(dir === "asc" ? "desc" : "asc");
    else setSort(key);
  };
  return (
    <>
      <PageHeader title="Stores and regions" subtitle={comparison?.label ?? "Loading the comparison window"} actions={<PhoneComparisonPicker />} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search store code" aria-label="Search store code" className="h-11 w-full sm:w-56 md:h-9" />
        <SelectFilter label="Region" value={region} options={regions.map((r) => ({ value: r, label: r }))} onChange={setRegion} allLabel="All regions" className={SELECT} />
        <SelectFilter label="Store format" value={format} options={formats.map((f) => ({ value: f, label: f }))} onChange={setFormat} allLabel="All formats" className={SELECT} />
        <label className="flex h-11 items-center gap-2 text-xs text-muted md:h-9">
          <Switch checked={lfl === "1"} onCheckedChange={(on) => setLfl(on ? "1" : "0")} aria-label="Like-for-like stores only" />
          Like-for-like only
        </label>
      </div>
      {/* Wait for the manifest so a deep-linked ?window= never flashes the default window's rows. */}
      <QueryView query={manifest} loading={<LoadingCard height={420} />}>
        {() => (
          <QueryView query={stores} loading={<LoadingCard height={420} />}>
            {(s) => {
              const all = s.comparisons[id] ?? [];
              const rows = sortScorecard(filterScorecard(all, { region, format, lfl: lfl === "1", q }), sort, dir);
              if (!rows.length) return <EmptyState title="No stores match these filters" hint="Clear the search or a filter." />;
              return (
                <>
                  <p className="mb-2 text-xs text-muted">{rows.length} of {all.length} stores</p>
                  <ScorecardTable rows={rows} sort={sort} dir={dir} onSort={onSort} onOpen={open} />
                </>
              );
            }}
          </QueryView>
        )}
      </QueryView>
    </>
  );
}
