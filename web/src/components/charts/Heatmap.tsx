import { cn } from "@/lib/utils";

export function Heatmap({
  label,
  rows,
  cols,
  value,
  color,
  format,
  rowLabel = (r) => r,
  colLabel = (c) => c,
  cellSize = 22,
  className,
}: {
  label: string;
  rows: string[];
  cols: string[];
  value: (row: string, col: string) => number | null;
  color: (v: number | null) => string;
  format: (v: number | null) => string;
  rowLabel?: (r: string) => string;
  colLabel?: (c: string) => string;
  cellSize?: number;
  className?: string;
}) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className={cn("overflow-x-auto rounded-md", className)}>
      <table className="border-separate" style={{ borderSpacing: 2 }}>
        <thead>
          <tr>
            <th />
            {cols.map((c) => (
              <th key={c} scope="col" className="h-16 align-bottom text-[10px] font-normal text-muted">
                <span className="inline-block origin-bottom-left translate-x-2 -rotate-60 whitespace-nowrap">{colLabel(c)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r}>
              <th scope="row" className="pr-2 text-right text-xs font-normal whitespace-nowrap text-muted">
                {rowLabel(r)}
              </th>
              {cols.map((c) => {
                const v = value(r, c);
                const label = `${rowLabel(r)}, ${colLabel(c)}: ${format(v)}`;
                return (
                  <td
                    key={c}
                    aria-label={label}
                    title={label}
                    className="rounded-[4px] transition-transform hover:scale-110"
                    style={{ width: cellSize, height: cellSize, background: color(v) }}
                  />
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
