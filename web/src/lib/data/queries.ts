import type { z } from "zod";
import { QueryClient, useQuery } from "@tanstack/react-query";
import { loadJson } from "./load";
import { manifestSchema, PAGE_FILES, type PageName, storeFileSchema } from "./schemas";

type PageData = { [K in PageName]: z.infer<(typeof PAGE_FILES)[K]["schema"]> };

// The data is a static export, so it never goes stale within a visit.
export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY, retry: 1, refetchOnWindowFocus: false } },
});

export function useManifest() {
  return useQuery({ queryKey: ["manifest"], queryFn: () => loadJson("manifest.json", manifestSchema) });
}

export function pageQueryOptions<N extends PageName>(name: N) {
  const { file, schema } = PAGE_FILES[name];
  // TypeScript cannot correlate the indexed schema with N, so state the page type explicitly.
  return {
    queryKey: ["page", name] as const,
    queryFn: () => loadJson(file, schema as unknown as z.ZodType<PageData[N]>),
  };
}

export function usePage<N extends PageName>(name: N) {
  return useQuery(pageQueryOptions(name));
}

export function useStoreFile(code: string | null) {
  return useQuery({
    queryKey: ["store", code],
    queryFn: () => loadJson(`stores/${code}.json`, storeFileSchema),
    enabled: code !== null,
  });
}
