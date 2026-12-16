import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { applyStoredTheme, ThemeProvider, useTheme } from "./theme";

function Probe() {
  const { theme, toggle } = useTheme();
  return <button onClick={toggle}>{theme}</button>;
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = "dark";
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    document.head.appendChild(meta);
  }
  meta.setAttribute("content", "#070B14");
});

test("dark is the default", () => {
  render(<ThemeProvider><Probe /></ThemeProvider>);
  expect(screen.getByRole("button")).toHaveTextContent("dark");
  expect(document.documentElement).toHaveClass("dark");
});

test("toggling switches to light and remembers it", async () => {
  render(<ThemeProvider><Probe /></ThemeProvider>);
  await userEvent.click(screen.getByRole("button"));
  expect(screen.getByRole("button")).toHaveTextContent("light");
  expect(document.documentElement).not.toHaveClass("dark");
  expect(localStorage.getItem("demandpulse-theme")).toBe("light");
  expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute("content", "#F6F7F9");
});

test("a remembered light theme is restored", () => {
  localStorage.setItem("demandpulse-theme", "light");
  render(<ThemeProvider><Probe /></ThemeProvider>);
  expect(screen.getByRole("button")).toHaveTextContent("light");
});

test("applyStoredTheme removes the dark class for a stored light theme", () => {
  localStorage.setItem("demandpulse-theme", "light");
  applyStoredTheme();
  expect(document.documentElement).not.toHaveClass("dark");
});
