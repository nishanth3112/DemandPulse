import { PageHeader } from "@/components/layout/AppShell";
import { PhoneComparisonPicker } from "@/components/layout/ComparisonPicker";
import { Rise, RiseItem } from "@/components/motion";
import { EmptyState, LoadingCard, QueryView } from "@/components/states";
import { BasketMissions } from "@/features/overview/BasketMissions";
import { BridgeChart } from "@/features/overview/BridgeChart";
import { CategoryContribution } from "@/features/overview/CategoryContribution";
import { OverviewKpis } from "@/features/overview/OverviewKpis";
import { RegionGrowth } from "@/features/overview/RegionGrowth";
import { RegionMix } from "@/features/overview/RegionMix";
import { TradingPattern } from "@/features/overview/TradingPattern";
import { WeeklyRevenue } from "@/features/overview/WeeklyRevenue";
import { useComparison } from "@/lib/comparison";
import { useManifest, usePage } from "@/lib/data/queries";

export default function OverviewPage() {
  const manifest = useManifest();
  const overview = usePage("overview");
  const { id, window: comparison } = useComparison();
  return (
    <>
      <PageHeader title="Executive overview" subtitle={comparison?.label ?? "Loading the comparison window"} actions={<PhoneComparisonPicker />} />
      <QueryView query={manifest} loading={<LoadingCard height={120} />}>
        {(m) => (
          <QueryView query={overview} loading={<LoadingCard height={420} />}>
            {(o) => {
              const c = o.comparisons[id];
              if (!c) return <EmptyState title="No data for this comparison window" hint="Choose another window in the top bar." />;
              return (
                <div className="flex flex-col gap-4">
                  <OverviewKpis kpis={c.kpis} weekly={o.weekly} />
                  <Rise className="flex flex-col gap-4">
                    <RiseItem><WeeklyRevenue weekly={o.weekly} manifest={m} comparison={comparison} /></RiseItem>
                    <RiseItem className="grid gap-4 xl:grid-cols-2">
                      <BridgeChart bridge={c.bridge} />
                      <RegionGrowth regions={c.regions} />
                    </RiseItem>
                    <RiseItem className="grid gap-4 xl:grid-cols-2">
                      <CategoryContribution categories={c.categories} />
                      <BasketMissions missions={o.missions} formats={m.formats} />
                    </RiseItem>
                    <RiseItem><RegionMix mix={c.mix} /></RiseItem>
                    <RiseItem><TradingPattern trading={o.trading} manifest={m} /></RiseItem>
                  </Rise>
                </div>
              );
            }}
          </QueryView>
        )}
      </QueryView>
    </>
  );
}
