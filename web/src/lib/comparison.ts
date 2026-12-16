import { useLocation } from "react-router";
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

/** `to` plus the current URL's `window` when it names a known window; no other parameter is carried. */
export function withWindow(to: string, search: string, windows: readonly string[]): string {
  const id = new URLSearchParams(search).get("window");
  if (id === null || !windows.includes(id)) return to;
  return `${to}${to.includes("?") ? "&" : "?"}window=${encodeURIComponent(id)}`;
}

/** `withWindow` bound to the current location and the manifest's windows. */
export function useWithWindow() {
  const { search } = useLocation();
  const ids = (useManifest().data?.comparisons ?? NONE).map((c) => c.id);
  return (to: string) => withWindow(to, search, ids);
}
