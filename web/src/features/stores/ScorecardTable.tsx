import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { DownloadCsvButton } from "@/components/DownloadCsvButton";
import { SelectFilter } from "@/components/filters/SelectFilter";
import { formatNumber, formatPct, formatRevenue } from "@/lib/format";
import { useIsPhone } from "@/lib/media";
import { cn } from "@/lib/utils";
import { SCORECARD_CSV_COLUMNS, scorecardCsvRows, type ScorecardRow, type SortKey } from "./model";

const COLUMNS: { key: SortKey; label: string; align?: "right"; render: (r: ScorecardRow) => string }[] = [
  { key: "store_region", label: "Region", render: (r) => r.store_region },
  { key: "store_format", label: "Format", render: (r) => r.store_format },
  { key: "current_revenue", label: "Revenue", align: "right", render: (r) => formatRevenue(r.current_revenue) },
  { key: "revenue_growth", label: "Growth", align: "right", render: (r) => formatPct(r.revenue_growth, { signed: true }) },
  { key: "basket_growth", label: "Basket growth", align: "right", render: (r) => formatPct(r.basket_growth, { signed: true }) },
  { key: "current_avg_basket_value", label: "Avg basket", align: "right", render: (r) => formatNumber(r.current_avg_basket_value) },
  { key: "revenue_index_vs_format", label: "Index vs format", align: "right", render: (r) => (r.revenue_index_vs_format === null ? "n/a" : formatNumber(r.revenue_index_vs_format, 0)) },
];

const growthTone = (v: number | null) => (v === null ? "text-muted" : v < 0 ? "text-down" : "text-up");

export function ScorecardTable({
  rows,
  sort,
  dir,
  onSort,
  onOpen,
}: {
  rows: ScorecardRow[];
  sort: SortKey;
  dir: "asc" | "desc";
  onSort: (key: SortKey) => void;
  onOpen: (code: string) => void;
}) {
  const phone = useIsPhone();
  const download = <DownloadCsvButton view="Store scorecard" columns={SCORECARD_CSV_COLUMNS} rows={scorecardCsvRows(rows)} />;
  if (phone) {
    const sortOptions = [{ value: "store_code", label: "Store" }, ...COLUMNS.map((c) => ({ value: c.key, label: c.label }))];
    return (
      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          <SelectFilter label="Sort by" value={sort} options={sortOptions} onChange={(v) => v && v !== sort && onSort(v as SortKey)} className="h-11 flex-1 text-sm" />
          <button type="button" onClick={() => onSort(sort)} className="card-surface inline-flex h-11 items-center gap-1 px-3 text-sm">
            {dir === "asc" ? <ArrowUp className="size-4" aria-hidden /> : <ArrowDown className="size-4" aria-hidden />}
            {dir === "asc" ? "Ascending" : "Descending"}
          </button>
          {download}
        </div>
      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li key={r.store_code}>
            <button type="button" aria-label={`Open ${r.store_code}`} onClick={() => onOpen(r.store_code)} className="card-surface flex min-h-11 w-full items-center justify-between gap-3 p-3 text-left">
              <span>
                <span className="block font-medium">{r.store_code}</span>
                <span className="text-xs text-muted">{r.store_region} · {r.store_format} · {formatRevenue(r.current_revenue)}</span>
              </span>
              <span className={cn("text-sm font-semibold tabular-nums", growthTone(r.revenue_growth))}>{formatPct(r.revenue_growth, { signed: true })}</span>
            </button>
          </li>
        ))}
      </ul>
      </div>
    );
  }
  const header = (key: SortKey, label: string, align?: "right") => {
    const Icon = sort !== key ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown;
    return (
      <th key={key} scope="col" aria-sort={sort === key ? (dir === "asc" ? "ascending" : "descending") : "none"} className={cn("py-2 pr-3 font-medium", align === "right" && "text-right")}>
        <button type="button" onClick={() => onSort(key)} className="inline-flex items-center gap-1 hover:text-foreground">
          {label}
          <Icon className="size-3" aria-hidden />
        </button>
      </th>
    );
  };
  return (
    <div role="region" aria-label="Store scorecard" tabIndex={0} className="card-surface overflow-x-auto rounded-md p-2">
      <div className="flex justify-end">{download}</div>
      <table className="w-full text-sm">
        <caption className="sr-only">Store scorecard</caption>
        <thead className="text-left text-xs text-muted">
          <tr>
            {header("store_code", "Store")}
            {COLUMNS.map((c) => header(c.key, c.label, c.align))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.store_code} className="border-t border-line hover:bg-chip/60">
              <th scope="row" className="py-1.5 pr-3 text-left font-medium">
                <button type="button" aria-label={`Open ${r.store_code}`} onClick={() => onOpen(r.store_code)} className="text-accent hover:underline">
                  {r.store_code}
                </button>
              </th>
              {COLUMNS.map((c) => (
                <td key={c.key} className={cn("py-1.5 pr-3 tabular-nums", c.align === "right" && "text-right", c.key === "revenue_growth" && growthTone(r.revenue_growth))}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
