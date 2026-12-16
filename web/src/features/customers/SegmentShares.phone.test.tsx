import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { customersFixture } from "@/test/fixtures";
import { SegmentShares } from "./SegmentShares";

vi.mock("@/lib/media", () => ({ useIsPhone: () => true }));

// jsdom has no layout, so Recharts draws no axes here: the vertical-bar orientation is checked in a real browser.
// What jsdom does keep is the container height, which the phone branch sizes per segment (7 * 52 = 364px; desktop is 300px).
const names = ["Champions", "Loyal", "Hibernating", "Potential loyalists", "Needs attention", "At risk", "Lost"];
const sevenSegments = [...customersFixture.segments, ...customersFixture.segments, ...customersFixture.segments]
  .slice(0, names.length)
  .map((s, i) => ({ ...s, rfm_segment: names[i] ?? "" }));

test("phones size the segment chart to its rows (horizontal bars)", () => {
  const { container } = render(<MemoryRouter><SegmentShares segments={sevenSegments} /></MemoryRouter>);
  expect(container.querySelector<HTMLElement>(".recharts-responsive-container")?.style.height).toBe("364px");
  expect(screen.getByText("Customers and revenue by segment")).toBeInTheDocument();
});
