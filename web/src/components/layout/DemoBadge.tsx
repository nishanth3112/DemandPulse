import { useManifest } from "@/lib/data/queries";
import { cn } from "@/lib/utils";

export function DemoBadge({ className }: { className?: string }) {
  const { data } = useManifest();
  if (!data?.synthetic) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-demo/35 bg-demo/12 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-demo",
        className,
      )}
      title="Every number was invented by the synthetic data generator. Real results are in the project docs."
    >
      DEMO DATA
    </span>
  );
}
