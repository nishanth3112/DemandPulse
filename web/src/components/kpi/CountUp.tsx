import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

/** Counts from the number on screen to `value`; shows the final value at once under reduced motion. */
export function CountUp({ value, format }: { value: number; format: (v: number) => string }) {
  const reduce = useReducedMotion();
  const onScreen = useRef(0);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const controls = animate(onScreen.current, value, {
      duration: 0.9,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        onScreen.current = v;
        setShown(v);
      },
      onComplete: () => {
        onScreen.current = value;
        setShown(value);
      },
    });
    return () => controls.stop();
  }, [value, reduce]);
  return <>{format(reduce ? value : shown)}</>;
}
