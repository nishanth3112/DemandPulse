import { useManifest } from "@/lib/data/queries";
import { cn } from "@/lib/utils";

export function DataBadge({ className }: { className?: string }) {
  const { data } = useManifest();
  if (!data) return null;
  if (!data.synthetic) {
    return (
      <span
        // text-muted on bg-chip is 4.4:1 in the light theme, so the text uses the foreground colour.
        className={cn(
          "inline-flex items-center rounded-full border border-line bg-chip px-2 py-0.5 text-[11px] font-semibold tracking-wide text-foreground",
          className,
        )}
        title="Data: dunnhumby, Let's Get Sort-of-Real. Aggregates for a non-commercial portfolio project; not affiliated with dunnhumby."
      >
        DUNNHUMBY DATA
      </span>
    );
  }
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
