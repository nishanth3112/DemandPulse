import { customersFixture } from "@/test/fixtures";
import { retentionGrid, topSegment } from "./model";

test("retention grid indexes cohorts and periods and marks the baseline cohort", () => {
  const g = retentionGrid(customersFixture.retention);
  expect(g.cohorts).toEqual([1, 2]);
  expect(g.periods).toEqual([0, 1, 2]);
  expect(g.value(2, 1)).toBeCloseTo(0.5, 9);
  expect(g.value(3, 0)).toBeNull();
  expect([...g.baseline]).toEqual([1]);
});

test("top segment is the one with the largest revenue share", () => {
  expect(topSegment(customersFixture.segments)?.rfm_segment).toBe("Champions");
});
