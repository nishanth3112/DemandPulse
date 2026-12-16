import { render, screen } from "@testing-library/react";
import App from "./App";

test("renders the shell with the overview page", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })));
  render(<App />);
  expect((await screen.findAllByText("DemandPulse")).length).toBeGreaterThan(0);
  expect(await screen.findByRole("heading", { name: "Executive overview" })).toBeInTheDocument();
  vi.unstubAllGlobals();
});
