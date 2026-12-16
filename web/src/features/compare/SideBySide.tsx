import { Check } from "lucide-react";
import { DownloadCsvButton } from "@/components/DownloadCsvButton";
import { useIsPhone } from "@/lib/media";
import { COMPARE_COLORS, compareRows } from "./model";
import type { StoreFile } from "@/lib/data/schemas";

type Rows = ReturnType<typeof compareRows>;

function Dot({ i }: { i: number }) {
  return <span aria-hidden className="inline-block size-2.5 rounded-full" style={{ background: COMPARE_COLORS[i] }} />;
}

function Value({ text, best }: { text: string; best: boolean }) {
  return best ? (
    <span className="inline-flex items-center gap-1 font-semibold text-accent">
      {text}
      <Check className="size-3.5" aria-hidden />
      <span className="sr-only"> (best)</span>
    </span>
  ) : (
    <>{text}</>
  );
}

export function SideBySide({ codes, cards, wapes, regions, windowLabel }: { codes: string[]; cards: (StoreFile["scorecard"][number] | null)[]; wapes: (number | null)[]; regions: string[]; windowLabel: string }) {
  const phone = useIsPhone();
  const rows: Rows = compareRows(cards, wapes, regions);
  return (
    <section aria-label="Side by side" className="card-surface p-4 md:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold tracking-tight">Side by side</h2>
          <p className="mt-0.5 mb-3 text-xs text-muted">{windowLabel}</p>
        </div>
        <DownloadCsvButton
          view="Side by side"
          columns={[{ key: "metric", label: "Metric" }, ...codes.map((c) => ({ key: c, label: c }))]}
          rows={rows.map((r) => ({ metric: r.label, ...Object.fromEntries(codes.map((c, i) => [c, r.display[i] ?? "n/a"])) }))}
        />
      </div>
      {phone ? (
        <div className="flex flex-col gap-3">
          {rows.map((r) => (
            <div key={r.key} className="rounded-lg border border-border p-3">
              <p className="mb-1 text-xs text-muted">{r.label}</p>
              {codes.map((c, i) => (
                <p key={c} className="flex items-center justify-between gap-2 text-sm tabular-nums">
                  <span className="flex items-center gap-2"><Dot i={i} />{c}</span>
                  <Value text={r.display[i] ?? "n/a"} best={r.best.has(i)} />
                </p>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div role="region" aria-label="Side by side table" tabIndex={0} className="overflow-x-auto rounded-md">
          <table className="w-full text-sm">
            <caption className="sr-only">Side by side</caption>
            <thead className="text-left text-xs text-muted">
              <tr>
                <th scope="col" className="py-2 pr-3 font-medium">Metric</th>
                {codes.map((c, i) => (
                  <th key={c} scope="col" className="py-2 pr-3 text-right font-medium">
                    <span className="inline-flex items-center gap-2"><Dot i={i} />{c}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-t border-border">
                  <th scope="row" className="py-2 pr-3 text-left font-normal">{r.label}</th>
                  {codes.map((c, i) => (
                    <td key={c} className="py-2 pr-3 text-right tabular-nums">
                      <Value text={r.display[i] ?? "n/a"} best={r.best.has(i)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-muted">Best is marked only when stores differ; lower is better for rank and forecast error; rank is compared only within one region.</p>
    </section>
  );
}
