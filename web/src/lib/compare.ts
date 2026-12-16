import { useSearchParams } from "react-router";
import { MAX_COMPARE, parseCompare } from "@/features/compare/model";
import { useManifest } from "@/lib/data/queries";

const NONE: string[] = [];

/** The compare set lives in the `stores` query parameter so a link reproduces it. */
export function useCompareSet() {
  const codes = useManifest().data?.stores.map((s) => s.store_code) ?? NONE;
  const [params, setParams] = useSearchParams();
  const selected = parseCompare(params.get("stores"), codes);
  // Before the manifest loads codes is empty, so parseCompare drops every stored code; writing then would wipe ?stores=.
  const write = (next: string[]) =>
    codes.length > 0 && setParams((prev) => {
      const out = new URLSearchParams(prev);
      if (next.length) out.set("stores", next.join(","));
      else out.delete("stores");
      return out;
    });
  return {
    selected,
    add: (code: string) => write([...new Set([...selected, code])].slice(0, MAX_COMPARE)),
    remove: (code: string) => write(selected.filter((c) => c !== code)),
  };
}
