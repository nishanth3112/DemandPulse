import { createContext, type ReactNode, useContext, useMemo, useState } from "react";

type PaletteValue = { open: boolean; setOpen: (v: boolean) => void };
const PaletteContext = createContext<PaletteValue | null>(null);

export function PaletteProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const value = useMemo(() => ({ open, setOpen }), [open]);
  return <PaletteContext.Provider value={value}>{children}</PaletteContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- the hook and provider share one module by design
export function usePalette() {
  const value = useContext(PaletteContext);
  if (!value) throw new Error("usePalette must be used inside PaletteProvider");
  return value;
}
