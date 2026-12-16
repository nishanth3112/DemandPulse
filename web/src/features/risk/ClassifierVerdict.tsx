import type { Risk } from "@/lib/data/schemas";

export function ClassifierVerdict({ classifier, target }: { classifier: Risk["classifier"]; target: string }) {
  return (
    <section className="card-surface flex min-w-0 flex-col gap-3 p-4 md:p-5" aria-label="Classifier check">
      <h2 className="text-sm font-semibold tracking-tight">Classifier check</h2>
      {Object.entries(classifier).map(([grain, v]) => {
        const skipped = "skipped" in v && typeof v.skipped === "string" ? v.skipped : null;
        const verdict = skipped === null ? (v as Record<string, { verdict: string }>)[target]?.verdict : undefined;
        return (
          <div key={grain}>
            <div className="text-xs font-medium text-muted">{grain.replaceAll("_", " ")}</div>
            <p className="text-sm">{skipped !== null ? `Skipped: ${skipped}` : (verdict ?? "No verdict for this target.")}</p>
          </div>
        );
      })}
    </section>
  );
}
