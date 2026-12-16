import { renderHook } from "@testing-library/react";
import { useChartAnimation } from "./animation";

vi.mock("motion/react", async (orig) => ({ ...(await orig<typeof import("motion/react")>()), useReducedMotion: () => true }));

// Asserted via the hook: motion's pathLength styles are not reliably observable in jsdom.
test("chart animation is off under reduced motion", () => {
  expect(renderHook(() => useChartAnimation()).result.current).toBe(false);
});
