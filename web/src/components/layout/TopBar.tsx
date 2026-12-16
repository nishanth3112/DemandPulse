import { useLocation } from "react-router";
import { NAV } from "@/lib/nav";
import { ComparisonPicker } from "./ComparisonPicker";
import { DemoBadge } from "./DemoBadge";
import { MobileNav } from "./MobileNav";
import { ThemeToggle } from "./ThemeToggle";

export function TopBar() {
  const { pathname } = useLocation();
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
        <DemoBadge className="xl:hidden" />
        <ThemeToggle />
      </div>
    </header>
  );
}
