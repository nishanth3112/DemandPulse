import { useQueryClient } from "@tanstack/react-query";
import { Download, GitCompareArrows, Moon, PlayCircle, SlidersHorizontal, Sun } from "lucide-react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { startStory } from "@/lib/story";
import { SORT_KEYS, filterScorecard, scorecardCsvRows, SCORECARD_CSV_COLUMNS, sortScorecard, type SortKey } from "@/features/stores/model";
import { useComparison } from "@/lib/comparison";
import { csvFileName, downloadCsv, toCsv } from "@/lib/csv";
import { pageQueryOptions, useManifest } from "@/lib/data/queries";
import { NAV } from "@/lib/nav";
import { usePalette } from "@/lib/palette";
import { useStoreDrawer } from "@/lib/store-drawer";
import { useTheme } from "@/lib/theme";

const PHONE_FULL_SCREEN = "max-md:inset-0 max-md:h-dvh max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none";

export default function CommandPaletteBody() {
  const { setOpen } = usePalette();
  const { theme, toggle } = useTheme();
  const manifest = useManifest().data;
  const { id: windowId } = useComparison();
  const { pathname, search } = useLocation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const drawer = useStoreDrawer();

  const run = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  const windowParam = params.get("window");
  const go = (to: string) => navigate({ pathname: to, search: windowParam ? `?window=${encodeURIComponent(windowParam)}` : "" });

  const usesWindow = pathname === "/" || pathname.startsWith("/stores") || pathname.startsWith("/compare");
  const setWindow = (id: string) => {
    const next = new URLSearchParams(usesWindow ? params : undefined);
    next.set("window", id);
    navigate({ pathname: usesWindow ? pathname : "/", search: `?${next}` });
  };

  const downloadScorecard = async () => {
    const stores = await queryClient.fetchQuery(pageQueryOptions("stores"));
    const region = manifest?.regions.find((r) => r === params.get("region")) ?? null;
    const format = manifest?.formats.find((f) => f === params.get("format")) ?? null;
    const sort = SORT_KEYS.find((k) => k === params.get("sort")) ?? ("revenue_growth" satisfies SortKey);
    const dir = params.get("dir") === "desc" ? "desc" : "asc";
    const rows = sortScorecard(
      filterScorecard(stores.comparisons[windowId] ?? [], { region, format, lfl: params.get("lfl") === "1", q: params.get("q") ?? "" }),
      sort,
      dir,
    );
    downloadCsv(csvFileName("/stores", "Store scorecard", search), toCsv(SCORECARD_CSV_COLUMNS, scorecardCsvRows(rows)));
  };

  return (
    <CommandDialog
      open
      onOpenChange={setOpen}
      title="Search"
      description="Jump to a page, a store or an action"
      className={`${PHONE_FULL_SCREEN} sm:max-w-none md:max-w-lg`}
    >
      <CommandInput placeholder="Search pages, stores and actions" />
      <CommandList className="max-md:max-h-none">
        <CommandEmpty>Nothing matches.</CommandEmpty>
        <CommandGroup heading="Pages">
          {NAV.map((item) => (
            <CommandItem key={item.to} value={`${item.label} ${item.title}`} onSelect={run(() => go(item.to))}>
              <item.icon aria-hidden />
              {item.label}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="Actions">
          <CommandItem value={`${theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} theme`} onSelect={run(toggle)}>
            {theme === "dark" ? <Sun aria-hidden /> : <Moon aria-hidden />}
            {theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          </CommandItem>
          {(manifest?.comparisons ?? []).map((c) => (
            <CommandItem key={c.id} value={`Comparison window: ${c.label}`} onSelect={run(() => setWindow(c.id))}>
              <SlidersHorizontal aria-hidden />
              Comparison window: {c.label}
            </CommandItem>
          ))}
          <CommandItem
            value="Compare stores"
            onSelect={run(() => {
              const stores = pathname.startsWith("/compare") ? params.get("stores") : null;
              navigate({ pathname: "/compare", search: stores ? `?stores=${encodeURIComponent(stores)}` : "" });
            })}
          >
            <GitCompareArrows aria-hidden />
            Compare stores
          </CommandItem>
          <CommandItem value="Start the guided story" onSelect={run(() => startStory(navigate))}>
            <PlayCircle aria-hidden />
            Start the guided story
          </CommandItem>
          <CommandItem value="Download the store scorecard (CSV)" onSelect={run(() => downloadScorecard().catch((error) => console.error("Scorecard download failed", error)))}>
            <Download aria-hidden />
            Download the store scorecard (CSV)
          </CommandItem>
        </CommandGroup>
        <CommandGroup heading="Stores">
          {(manifest?.stores ?? []).map((s) => (
            <CommandItem
              key={s.store_code}
              value={`${s.store_code} ${s.store_region} ${s.store_format}`}
              onSelect={run(() => drawer.open(s.store_code))}
            >
              {s.store_code}
              <span className="text-xs text-muted">{s.store_region} · {s.store_format}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
