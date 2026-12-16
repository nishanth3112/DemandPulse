import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import NotFoundPage from "./NotFoundPage";

test("an unknown address says so and links home", () => {
  const router = createMemoryRouter([{ path: "*", element: <NotFoundPage /> }], { initialEntries: ["/nope"] });
  render(<RouterProvider router={router} />);
  expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Go to the overview" })).toHaveAttribute("href", "/");
});
