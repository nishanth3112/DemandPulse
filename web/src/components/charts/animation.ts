import { useReducedMotion } from "motion/react";

/** True when chart animations are allowed. */
export const useChartAnimation = () => !useReducedMotion();
