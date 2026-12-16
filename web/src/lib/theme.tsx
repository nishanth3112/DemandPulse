import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";

export type Theme = "dark" | "light";
const STORAGE_KEY = "demandpulse-theme";

const ThemeContext = createContext<{ theme: Theme; toggle: () => void } | null>(null);

function readStored(): Theme {
  try {
    return localStorage.getItem(STORAGE_KEY) === "light" ? "light" : "dark";
  } catch {
    // Privacy modes throw on storage access; dark is the default.
    return "dark";
  }
}

function paint(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#070B14" : "#F6F7F9");
}

// eslint-disable-next-line react-refresh/only-export-components -- the hook and provider share one module by design
export function applyStoredTheme() {
  paint(readStored());
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(readStored);
  useEffect(() => {
    paint(theme);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // A failed write only means the choice is not remembered.
    }
  }, [theme]);
  const toggle = useCallback(() => setTheme((t) => (t === "dark" ? "light" : "dark")), []);
  return <ThemeContext.Provider value={{ theme, toggle }}>{children}</ThemeContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- the hook and provider share one module by design
export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme must be used inside ThemeProvider");
  return value;
}
