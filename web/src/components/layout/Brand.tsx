import { cn } from "@/lib/utils";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <img src="/favicon.svg" alt="" className="size-7 rounded-lg shadow-[0_0_18px_rgb(45_212_191/0.35)]" />
      <div className={cn(compact && "sr-only")}>
        <div className="text-sm font-semibold tracking-tight">DemandPulse</div>
        <div className="text-[11px] text-muted">Retail demand intelligence</div>
      </div>
    </div>
  );
}
