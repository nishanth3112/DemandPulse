import { type ReactNode, useId, useState } from "react";
import { DownloadCsvButton } from "@/components/DownloadCsvButton";
import { Switch } from "@/components/ui/switch";
import type { CsvCell } from "@/lib/csv";
import { cn } from "@/lib/utils";

export type TableSpec = {
  columns: { key: string; label: string; align?: "left" | "right" }[];
  rows: Record<string, CsvCell>[];
};

export function ChartCard({
  title,
  subtitle,
  summary,
  actions,
  table,
  className,
  children,
}: {
  title: string;
  subtitle?: string;
  summary: string;
  actions?: ReactNode;
  table?: TableSpec;
  className?: string;
  children: ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  const switchId = useId();
  return (
    <section className={cn("card-surface flex min-w-0 flex-col p-4 md:p-5", className)} aria-label={title}>
      <header className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-xs text-muted">{subtitle}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {actions}
          {table ? <DownloadCsvButton view={title} columns={table.columns} rows={table.rows} /> : null}
          {table ? (
            <label htmlFor={switchId} className="flex min-h-11 items-center gap-2 px-1 text-xs text-muted md:min-h-0 md:px-0">
              <Switch id={switchId} checked={asTable} onCheckedChange={setAsTable} aria-label="View as table" />
              Table
            </label>
          ) : null}
        </div>
      </header>
      <p className="sr-only">{summary}</p>
      {asTable && table ? (
        <div className="max-h-96 overflow-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">{title}</caption>
            <thead className="sticky top-0 bg-panel text-left text-xs text-muted">
              <tr>
                {table.columns.map((c) => (
                  <th key={c.key} scope="col" className={cn("py-2 pr-3 font-medium", c.align === "right" && "text-right")}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, i) => (
                <tr key={i} className="border-t border-line">
                  {table.columns.map((c) => (
                    <td key={c.key} className={cn("py-1.5 pr-3 tabular-nums", c.align === "right" && "text-right")}>
                      {row[c.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="min-w-0 flex-1">{children}</div>
      )}
    </section>
  );
}
