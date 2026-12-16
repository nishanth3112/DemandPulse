import { PageHeader } from "@/components/layout/AppShell";
import { Rise, RiseItem } from "@/components/motion";
import { QueryView } from "@/components/states";
import { CAVEATS, DEMO_CAVEAT, SCORING } from "@/features/methodology/content";
import { methodologyFacts } from "@/features/methodology/model";
import { Pipeline } from "@/features/methodology/Pipeline";
import { useManifest, usePage } from "@/lib/data/queries";

export default function MethodologyPage() {
  const manifest = useManifest();
  const forecasts = usePage("forecasts");
  return (
    <>
      <PageHeader title="How it works" subtitle="How the numbers on this site are made, and what they cannot tell you" />
      <QueryView query={manifest}>
        {(m) => (
          <Rise>
            <RiseItem><Pipeline /></RiseItem>
            <RiseItem className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <section className="card-surface p-5">
                <h2 className="mb-3 text-base font-semibold">Facts from the data</h2>
                <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 text-sm">
                  {methodologyFacts(m, forecasts.data).map((f) => (
                    <div key={f.label} className="contents">
                      <dt className="text-muted">{f.label}</dt>
                      <dd>{f.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
              <section className="card-surface p-5">
                <h2 className="mb-3 text-base font-semibold">How forecasts are scored</h2>
                <ul className="list-disc space-y-2 pl-5 text-sm">{SCORING.map((s) => <li key={s}>{s}</li>)}</ul>
              </section>
            </RiseItem>
            <RiseItem>
              <section className="card-surface p-5">
                <h2 className="mb-3 text-base font-semibold">Caveats</h2>
                <ul className="list-disc space-y-2 pl-5 text-sm">
                  {CAVEATS.map((c) => <li key={c}>{c}</li>)}
                  {m.synthetic ? <li>{DEMO_CAVEAT}</li> : null}
                </ul>
              </section>
            </RiseItem>
          </Rise>
        )}
      </QueryView>
    </>
  );
}
