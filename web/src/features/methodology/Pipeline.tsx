import { Check } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Fragment, useState } from "react";
import { cn } from "@/lib/utils";
import { STAGES } from "./content";

// Two separate SVGs (horizontal from lg, vertical below) so the dot is never distorted.
function Connector({ animate, index }: { animate: boolean; index: number }) {
  const draw = { duration: 0.5, delay: animate ? index * 0.07 + 0.1 : 0 };
  const flow = { duration: 2.4, repeat: Infinity, ease: "linear" as const, delay: index * 0.4 };
  const line = { stroke: "var(--line)", strokeWidth: 2, strokeLinecap: "round" as const };
  const initial = animate ? { pathLength: 0 } : false;
  return (
    <div className="flex justify-center lg:w-12 lg:shrink-0 lg:items-center">
      <svg aria-hidden className="h-6 w-2 lg:hidden" viewBox="0 0 8 24">
        <motion.line x1="4" y1="2" x2="4" y2="22" {...line} initial={initial} animate={{ pathLength: 1 }} transition={draw} />
        {animate ? (
          <>
            <motion.circle cx="4" r="5" fill="var(--accent)" initial={{ cy: 2, opacity: 0 }}
              animate={{ cy: [2, 22], opacity: [0, 0.2, 0.2, 0] }} transition={flow} />
            <motion.circle cx="4" r="3" fill="var(--accent)" initial={{ cy: 2, opacity: 0 }}
              animate={{ cy: [2, 22], opacity: [0, 1, 1, 0] }} transition={flow} />
          </>
        ) : null}
      </svg>
      <svg aria-hidden className="hidden h-2 w-12 lg:block" viewBox="0 0 48 8">
        <motion.line x1="2" y1="4" x2="46" y2="4" {...line} initial={initial} animate={{ pathLength: 1 }} transition={draw} />
        {animate ? (
          <>
            <motion.circle cy="4" r="5" fill="var(--accent)" initial={{ cx: 2, opacity: 0 }}
              animate={{ cx: [2, 46], opacity: [0, 0.2, 0.2, 0] }} transition={flow} />
            <motion.circle cy="4" r="3" fill="var(--accent)" initial={{ cx: 2, opacity: 0 }}
              animate={{ cx: [2, 46], opacity: [0, 1, 1, 0] }} transition={flow} />
          </>
        ) : null}
      </svg>
    </div>
  );
}

export function Pipeline() {
  const animate = !(useReducedMotion() ?? false);
  const [selected, setSelected] = useState(0);
  const stage = STAGES[selected];
  if (!stage) return null;
  return (
    <section aria-label="Pipeline" className="card-surface mb-4 p-5">
      <h2 className="text-base font-semibold">Pipeline</h2>
      <p className="mb-4 text-sm text-muted">From the public zips to this page; choose a stage for its checks</p>
      <div className="flex flex-col items-stretch lg:flex-row">
        {STAGES.map((s, i) => (
          <Fragment key={s.id}>
            <motion.button
              type="button"
              aria-pressed={i === selected}
              onClick={() => setSelected(i)}
              initial={animate ? { opacity: 0, y: 10 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: animate ? i * 0.07 : 0 }}
              className={cn(
                "flex h-11 w-full items-center gap-2 rounded-lg border px-3 text-left text-sm font-medium focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none lg:h-14 lg:min-w-0 lg:flex-1 lg:basis-0",
                i === selected ? "border-accent bg-chip" : "border-border hover:bg-chip",
              )}
            >
              <span className="text-xs text-muted tabular-nums">{i + 1}</span>
              <span className="truncate lg:line-clamp-2 lg:whitespace-normal lg:leading-tight">{s.title}</span>
            </motion.button>
            {i < STAGES.length - 1 ? <Connector animate={animate} index={i} /> : null}
          </Fragment>
        ))}
      </div>
      <motion.div
        key={stage.id}
        className="mt-4 rounded-lg bg-chip p-4"
        initial={animate ? { opacity: 0 } : false}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.25 }}
      >
        <p className="text-sm">{stage.what}</p>
        <ul className="mt-3 flex flex-col gap-1.5 text-sm">
          {stage.checks.map((c) => (
            <li key={c} className="flex items-start gap-2"><Check className="mt-0.5 size-4 shrink-0 text-up" aria-hidden />{c}</li>
          ))}
        </ul>
      </motion.div>
    </section>
  );
}
