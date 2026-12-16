import { Menu } from "lucide-react";
import { useState } from "react";
import { NavLink } from "react-router";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useWithWindow } from "@/lib/comparison";
import { NAV } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { Brand } from "./Brand";

export function MobileNav() {
  const [open, setOpen] = useState(false);
  const link = useWithWindow();
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="icon" aria-label="Open menu" className="size-11 md:hidden">
          <Menu className="size-5" aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 border-line bg-background p-5">
        <SheetTitle className="sr-only">Menu</SheetTitle>
        <Brand />
        <nav aria-label="Main" className="mt-6 flex flex-col gap-1">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={link(to)}
              end={to === "/"}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                cn("flex h-11 items-center gap-3 rounded-lg px-3 text-sm text-muted", isActive && "bg-chip text-foreground")
              }
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
