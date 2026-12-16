export function RiskNotes() {
  return (
    <aside aria-label="How to read this page" className="rounded-xl border border-demo/35 bg-demo/8 p-4 text-sm">
      <ul className="flex flex-col gap-1.5">
        <li>Targets are hypothetical: last year's revenue, held flat or grown by recent network growth. The data has no budgets.</li>
        <li>Every window is historical, so whether a store missed is known only in hindsight.</li>
        <li>Probabilities rank stores well but are not calibrated chances.</li>
      </ul>
    </aside>
  );
}
