import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DataError } from "@/lib/data/load";
import type { UseQueryResult } from "@tanstack/react-query";
import { EmptyState, ErrorCard, LoadingCard, QueryView } from "./states";

test("loading card is announced to screen readers", () => {
  render(<LoadingCard />);
  expect(screen.getByRole("status")).toHaveAccessibleName("Loading");
});

test("empty state shows its title and hint", () => {
  render(<EmptyState title="No stores match" hint="Clear a filter to see more." />);
  expect(screen.getByText("No stores match")).toBeInTheDocument();
  expect(screen.getByText("Clear a filter to see more.")).toBeInTheDocument();
});

test("error card names the file and retries", async () => {
  const onRetry = vi.fn();
  render(<ErrorCard error={new DataError("risk.json", "risk.json could not be loaded (HTTP 404)")} onRetry={onRetry} />);
  expect(screen.getByRole("alert")).toHaveTextContent("risk.json could not be loaded");
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(onRetry).toHaveBeenCalledOnce();
});

function fakeQuery(fields: object) {
  return fields as unknown as UseQueryResult<string, Error>;
}

test("QueryView shows the loading card while pending", () => {
  render(<QueryView query={fakeQuery({ isPending: true, isError: false })}>{(d) => <p>{d}</p>}</QueryView>);
  expect(screen.getByRole("status")).toHaveAccessibleName("Loading");
});

test("QueryView shows the error and retries via refetch", async () => {
  const refetch = vi.fn();
  const query = fakeQuery({ isPending: false, isError: true, error: new Error("boom"), refetch });
  render(<QueryView query={query}>{(d) => <p>{d}</p>}</QueryView>);
  expect(screen.getByRole("alert")).toHaveTextContent("boom");
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(refetch).toHaveBeenCalledOnce();
});

test("QueryView renders children with the data on success", () => {
  render(<QueryView query={fakeQuery({ isPending: false, isError: false, data: "hello" })}>{(d) => <p>{d}</p>}</QueryView>);
  expect(screen.getByText("hello")).toBeInTheDocument();
});
