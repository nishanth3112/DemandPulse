export type WaterfallStep = { label: string; value: number; kind: "total" | "delta" };
export type WaterfallBar = { label: string; low: number; high: number; value: number; tone: "total" | "up" | "down" };

/** Each change floats on the running total; totals stand on zero. */
export function waterfallBars(steps: WaterfallStep[]): WaterfallBar[] {
  let running = 0;
  return steps.map((step) => {
    if (step.kind === "total") {
      running = step.value;
      return { label: step.label, low: 0, high: step.value, value: step.value, tone: "total" };
    }
    const start = running;
    running += step.value;
    return {
      label: step.label,
      low: Math.min(start, running),
      high: Math.max(start, running),
      value: step.value,
      tone: step.value >= 0 ? "up" : "down",
    };
  });
}
