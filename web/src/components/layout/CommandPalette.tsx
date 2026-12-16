import { lazy, Suspense, useEffect } from "react";
import { usePalette } from "@/lib/palette";

const CommandPaletteBody = lazy(() => import("./CommandPaletteBody"));

export function CommandPalette() {
  const { open, setOpen } = usePalette();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (e.repeat) return;
        setOpen(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);
  return open ? (
    <Suspense fallback={null}>
      <CommandPaletteBody />
    </Suspense>
  ) : null;
}
