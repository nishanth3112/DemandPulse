import { motion } from "motion/react";
import { useChartAnimation } from "./animation";

export function Sparkline({ values, height = 28 }: { values: number[]; height?: number }) {
  const animate = useChartAnimation();
  if (values.length < 2) return <div style={{ height }} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 100},${height - 2 - ((v - min) / span) * (height - 4)}`).join(" ");
  return (
    <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }} aria-hidden>
      <motion.polyline
        points={points}
        fill="none"
        stroke="var(--accent)"
        strokeWidth={1.6}
        vectorEffect="non-scaling-stroke"
        {...(animate && {
          initial: { pathLength: 0 },
          animate: { pathLength: 1 },
          transition: { duration: 1, ease: [0.16, 1, 0.3, 1], delay: 0.35 },
        })}
      />
    </svg>
  );
}
