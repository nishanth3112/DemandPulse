import { useManifest } from "@/lib/data/queries";
import { useParam } from "@/lib/url-state";

const NONE: never[] = [];

/**
 * The comparison window in the URL (`window`), defaulting to the manifest's first one.
 * `id` is the fallback until `ready`; render window-dependent data only when ready (pages already wait for the manifest).
 */
export function useComparison() {
  const options = useManifest().data?.comparisons ?? NONE;
  const ids = options.map((c) => c.id);
  const [id, set] = useParam("window", ids, ids[0] ?? "window_vs_year_ago");
  return { id, set, ready: options.length > 0, window: options.find((c) => c.id === id), options };
}
