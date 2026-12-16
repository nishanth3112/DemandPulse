/** Shared Recharts styling: everything reads the CSS tokens, so charts follow the theme. */
export const chartTheme = {
  axis: { stroke: "var(--line)", tick: { fill: "var(--muted)", fontSize: 11 }, tickLine: false },
  grid: { stroke: "var(--line)", strokeDasharray: "3 3", vertical: false },
  tooltipCursor: { stroke: "var(--muted)", strokeDasharray: "3 3" },
  colors: {
    accent: "var(--accent)",
    muted: "var(--muted)",
    up: "var(--up)",
    down: "var(--down)",
    line: "var(--line)",
  },
  margin: { top: 8, right: 12, bottom: 4, left: 4 },
} as const;
