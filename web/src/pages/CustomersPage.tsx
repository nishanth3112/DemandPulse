import { PageHeader } from "@/components/layout/AppShell";
import { KpiCard } from "@/components/kpi/KpiCard";
import { Rise, RiseItem } from "@/components/motion";
import { LoadingCard, QueryView } from "@/components/states";
import { CohortRetention } from "@/features/customers/CohortRetention";
import { topSegment } from "@/features/customers/model";
import { SegmentShares } from "@/features/customers/SegmentShares";
import { usePage } from "@/lib/data/queries";
import { formatPct } from "@/lib/format";

export default function CustomersPage() {
  const customers = usePage("customers");
  return (
    <>
      <PageHeader title="Customers" subtitle="Loyalty-card customers: who they are and how they return" />
      <QueryView query={customers} loading={<LoadingCard height={420} />}>
        {(c) => {
          const top = topSegment(c.segments);
          return (
            <div className="flex flex-col gap-4">
              <p className="text-xs text-muted">Customer views cover loyalty-card baskets only.</p>
              <Rise className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <RiseItem><KpiCard label="Revenue on loyalty cards" value={c.coverage.revenue_share} format={(v) => formatPct(v)} /></RiseItem>
                <RiseItem><KpiCard label="Baskets on loyalty cards" value={c.coverage.basket_share} format={(v) => formatPct(v)} /></RiseItem>
                {/* A name, not a number: value null makes KpiCard render format(null) as plain text. */}
                <RiseItem><KpiCard label="Top segment" value={null} format={() => top?.rfm_segment ?? "n/a"} delta={top ? { value: null, label: `${formatPct(top.revenue_share)} of revenue` } : undefined} /></RiseItem>
              </Rise>
              <SegmentShares segments={c.segments} />
              <CohortRetention retention={c.retention} />
            </div>
          );
        }}
      </QueryView>
    </>
  );
}
