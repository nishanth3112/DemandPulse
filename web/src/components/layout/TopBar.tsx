import { PlayCircle, Search } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { startStory } from "@/lib/story";
import { NAV } from "@/lib/nav";
import { usePalette } from "@/lib/palette";
import { ComparisonPicker } from "./ComparisonPicker";
import { DemoBadge } from "./DemoBadge";
import { MobileNav } from "./MobileNav";
import { ThemeToggle } from "./ThemeToggle";

const IS_MAC = typeof navigator !== "undefined" && /mac/i.test(navigator.platform || navigator.userAgent);

export function TopBar() {
  const { setOpen } = usePalette();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const current = NAV.find((item) => (item.to === "/" ? pathname === "/" : pathname.startsWith(item.to)));
  const usesWindow = pathname === "/" || pathname.startsWith("/stores") || pathname.startsWith("/compare");
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-background/80 px-4 backdrop-blur md:px-6">
      <MobileNav />
      <span className="truncate text-sm font-medium md:hidden">{current?.label ?? "DemandPulse"}</span>
      <div className="ml-auto flex items-center gap-2">
        {usesWindow ? (
          <div className="hidden md:block">
            <ComparisonPicker />
          </div>
        ) : null}
        <Button
          variant="outline"
          aria-label="Search pages, stores and actions"
          onClick={() => setOpen(true)}
          className="size-11 px-0 md:size-9 lg:h-9 lg:w-56 lg:justify-start lg:gap-2 lg:px-3"
        >
          <Search className="size-4" aria-hidden />
          <span className="hidden text-muted lg:inline">Search</span>
          <kbd className="ml-auto hidden rounded border border-line px-1.5 text-[10px] text-muted lg:inline">{IS_MAC ? "⌘K" : "Ctrl K"}</kbd>
        </Button>
        <Button
          variant="outline"
          aria-label="Start the guided story"
          onClick={() => startStory(navigate)}
          className="size-11 px-0 md:h-9 md:w-auto md:gap-2 md:px-3"
        >
          <PlayCircle className="size-4" aria-hidden />
          <span className="hidden md:inline">Guided story</span>
        </Button>
        <DemoBadge className="xl:hidden" />
        <ThemeToggle />
      </div>
    </header>
  );
}
