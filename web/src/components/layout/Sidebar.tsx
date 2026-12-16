import { motion } from "motion/react";
import { NavLink } from "react-router";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useWithWindow } from "@/lib/comparison";
import { NAV } from "@/lib/nav";
import { Brand } from "./Brand";
import { DemoBadge } from "./DemoBadge";

/** Full sidebar from 1280 px; an icon rail with tooltips from 768 px. */
export function Sidebar() {
  const link = useWithWindow();
  return (
    <aside className="sticky top-0 hidden h-dvh shrink-0 flex-col gap-6 border-r border-line px-3 py-5 md:flex md:w-16 xl:w-60">
      <div className="px-1.5">
        <span className="xl:hidden"><Brand compact /></span>
        <span className="hidden xl:block"><Brand /></span>
      </div>
      <nav aria-label="Main" className="flex flex-col gap-1">
        {NAV.map(({ to, label, icon: Icon }) => (
          <Tooltip key={to}>
            <TooltipTrigger asChild>
              <NavLink
                to={link(to)}
                end={to === "/"}
                // Slot (asChild) cannot merge a className function, so style the active state via aria-current.
                className="relative isolate flex h-10 items-center gap-3 rounded-lg px-3 text-sm text-muted transition-colors hover:text-foreground aria-[current=page]:text-foreground"
              >
                {({ isActive }) => (
                  <>
                    {isActive ? (
                      <motion.span
                        layoutId="nav-active"
                        className="absolute inset-0 -z-10 rounded-lg bg-chip shadow-[inset_2px_0_0_var(--accent)]"
                        transition={{ type: "spring", stiffness: 500, damping: 40 }}
                      />
                    ) : null}
                    <Icon className="relative size-4 shrink-0" aria-hidden />
                    <span className="relative md:sr-only xl:not-sr-only">{label}</span>
                  </>
                )}
              </NavLink>
            </TooltipTrigger>
            <TooltipContent side="right" className="xl:hidden">{label}</TooltipContent>
          </Tooltip>
        ))}
      </nav>
      <div className="mt-auto hidden px-1.5 xl:block">
        <DemoBadge />
      </div>
    </aside>
  );
}
