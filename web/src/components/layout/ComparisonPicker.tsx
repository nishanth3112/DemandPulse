import { SelectFilter } from "@/components/filters/SelectFilter";
import { useComparison } from "@/lib/comparison";

export function ComparisonPicker({ className = "h-11 w-[220px] text-xs md:h-9 md:w-[300px]" }: { className?: string }) {
  const { id, set, options } = useComparison();
  if (!options.length) return null;
  return (
    <SelectFilter
      label="Comparison window"
      value={id}
      options={options.map((c) => ({ value: c.id, label: c.label }))}
      onChange={(v) => v && set(v)}
      className={className}
    />
  );
}

/** For a page's header actions: below md the picker does not fit the top bar. */
export function PhoneComparisonPicker() {
  const { options } = useComparison();
  if (!options.length) return null;
  return (
    <div className="w-full md:hidden">
      <ComparisonPicker className="h-11 w-full text-xs data-[size=default]:h-11" />
    </div>
  );
}
