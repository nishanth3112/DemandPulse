import { AnimatePresence, MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { useLocation, useOutlet } from "react-router";
import { PageTransition } from "@/components/motion";
import { StoreDrawer } from "@/features/stores/StoreDrawer";
import { PaletteProvider } from "@/lib/palette";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CommandPalette } from "./CommandPalette";
import { DataCredit } from "./DataCredit";
import { Story } from "./Story";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

export function AppShell() {
  const location = useLocation();
  const outlet = useOutlet();
  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={200}>
        <PaletteProvider>
        <div className="flex min-h-dvh">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <TopBar />
            <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 md:px-6 xl:px-8">
              <AnimatePresence mode="wait">
                <PageTransition key={location.pathname}>
                  {outlet}
                </PageTransition>
              </AnimatePresence>
              <DataCredit />
            </main>
          </div>
        </div>
        <StoreDrawer />
        <CommandPalette />
        <Story />
        </PaletteProvider>
      </TooltipProvider>
    </MotionConfig>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-[28px]">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
