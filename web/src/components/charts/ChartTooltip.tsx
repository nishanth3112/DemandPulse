type Entry = { name?: string | number; value?: number | string; color?: string };

/** Recharts `content` renderer in the project's card style. */
export function ChartTooltip({
  active,
  payload,
  label,
  format = (v: number) => String(v),
  labelFormat = (l: string | number) => String(l),
}: {
  active?: boolean;
  payload?: Entry[];
  label?: string | number;
  format?: (v: number) => string;
  labelFormat?: (l: string | number) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="card-surface min-w-36 px-3 py-2 text-xs shadow-lg">
      {label !== undefined ? <div className="mb-1 font-medium">{labelFormat(label)}</div> : null}
      {payload.map((entry, i) => (
        <div key={`${entry.name}-${i}`} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted">
            <span className="size-2 rounded-full" style={{ background: entry.color }} />
            {entry.name}
          </span>
          <span className="font-medium tabular-nums">{typeof entry.value === "number" ? format(entry.value) : entry.value}</span>
        </div>
      ))}
    </div>
  );
}
