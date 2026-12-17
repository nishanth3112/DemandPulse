import { useManifest } from "@/lib/data/queries";

export function DataCredit() {
  const { data } = useManifest();
  if (!data || data.synthetic) return null;
  return (
    <p className="mt-10 border-t border-line pt-4 text-xs text-muted">
      Data:{" "}
      <a
        href="https://www.dunnhumby.com/source-files/"
        target="_blank"
        rel="noopener noreferrer"
        className="text-accent underline underline-offset-2"
      >
        dunnhumby, Let&apos;s Get Sort-of-Real
      </a>{" "}
      (a synthetic retail dataset), shown as aggregates for a non-commercial portfolio project. Not affiliated with or
      endorsed by dunnhumby.
    </p>
  );
}
