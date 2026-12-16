import { useManifest } from "@/lib/data/queries";
import { useOptionalParam } from "@/lib/url-state";

const NONE: string[] = [];

/** The store drawer is driven by the `store` query parameter, so any page can open it and links share it. */
export function useStoreDrawer() {
  const codes = useManifest().data?.stores.map((s) => s.store_code) ?? NONE;
  const [code, setCode] = useOptionalParam("store", codes);
  return { code, open: (next: string) => setCode(next), close: () => setCode(null) };
}
