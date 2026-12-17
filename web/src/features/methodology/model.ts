import { bestModel } from "@/features/forecasts/model";
import type { Forecasts, Manifest } from "@/lib/data/schemas";
import { formatPct } from "@/lib/format";

export function methodologyFacts(m: Manifest, f: Forecasts | undefined) {
  const main = m.runs.find((r) => r.id === "main") ?? m.runs[0];
  const board = (main && f?.runs[main.id]?.leaderboard) || [];
  const best = bestModel(board);
  const naive = board.find((r) => r.model === "seasonal_naive");
  const label = (id: string) => m.models.find((x) => x.id === id)?.label ?? id;
  const origins = main?.origins.length ?? 0;
  return [
    { label: "Data", value: m.synthetic ? "Invented demo data shaped like the real dataset" : "dunnhumby's Let's Get Sort-of-Real dataset (synthetic retail transactions), shown as aggregates" },
    { label: "Weeks", value: `${m.weeks.count} weeks, ${m.weeks.first} to ${m.weeks.last}` },
    { label: "Stores", value: `${m.stores.length} stores in ${m.regions.length} regions and ${m.formats.length} formats` },
    { label: "Forecasting models", value: String(m.models.length) },
    { label: "Backtest", value: main ? `${origins} rolling origin${origins === 1 ? "" : "s"}, 13 weeks ahead` : "n/a" },
    {
      label: "Best forecast",
      value: best ? `${label(best.model)}: ${formatPct(best.wape)} WAPE${naive && naive.model !== best.model ? ` (seasonal naive ${formatPct(naive.wape)})` : ""}` : "n/a",
    },
  ];
}
