import { motion } from "motion/react";
import { Sparkline } from "@/components/charts/Sparkline";
import { formatPct } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CountUp } from "./CountUp";

export function KpiCard({
  label,
  value,
  format,
  delta,
  spark,
  hint,
}: {
  label: string;
  value: number | null;
  format: (v: number | null) => string;
  delta?: { value: number | null; label?: string };
  spark?: number[];
  hint?: string;
}) {
  const tone = delta?.value == null ? "" : delta.value >= 0 ? "text-up bg-up/12" : "text-down bg-down/12";
  return (
    <motion.div
      data-slot="kpi-card"
      whileHover={{ y: -3 }}
      transition={{ type: "spring", stiffness: 400, damping: 30 }}
      className="card-surface group relative flex h-full flex-col justify-between gap-2 overflow-hidden p-4"
      title={hint}
    >
      <div className="pointer-events-none absolute inset-0 opacity-0 transition-opacity group-hover:opacity-100 [background:radial-gradient(180px_circle_at_50%_0%,color-mix(in_oklab,var(--accent)_14%,transparent),transparent_70%)]" />
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className="text-2xl font-semibold tracking-tight tabular-nums">
        {value === null ? format(null) : <CountUp value={value} format={(v) => format(v)} />}
      </div>
      <div className="flex min-h-5 items-center gap-2">
        {delta && delta.value !== null ? (
          <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums", tone)}>
            {delta.value >= 0 ? "▲" : "▼"} <span>{formatPct(delta.value, { signed: true })}</span>
          </span>
        ) : null}
        {delta?.label ? <span className="text-[11px] text-muted">{delta.label}</span> : null}
      </div>
      {spark ? <Sparkline values={spark} /> : <div className="h-7" />}
    </motion.div>
  );
}
