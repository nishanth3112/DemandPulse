const MODEL_COLORS: Record<string, string> = {
  ensemble: "var(--accent)",
  ensemble_baselines: "#22D3EE",
  lightgbm: "#6366F1",
  lightgbm_v2: "#A78BFA",
  seasonal_naive: "#F59E0B",
  trailing_mean_13: "#EC4899",
  own_trend: "var(--muted)",
  random: "var(--muted)",
};

/** One colour per model on every chart. */
export function modelColor(id: string): string {
  return MODEL_COLORS[id] ?? "var(--muted)";
}
