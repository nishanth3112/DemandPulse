import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { manifestFixture } from "@/test/fixtures";
import { DataBadge } from "./DataBadge";

function renderBadge(synthetic?: boolean) {
  const client = new QueryClient();
  if (synthetic !== undefined) client.setQueryData(["manifest"], { ...manifestFixture, synthetic });
  return render(
    <QueryClientProvider client={client}>
      <DataBadge />
    </QueryClientProvider>,
  );
}

test("renders nothing before the manifest loads", () => {
  const { container } = renderBadge();
  expect(container).toBeEmptyDOMElement();
});

test("synthetic data keeps the demo badge", () => {
  renderBadge(true);
  expect(screen.getByText("DEMO DATA")).toHaveAttribute(
    "title",
    "Every number was invented by the synthetic data generator. Real results are in the project docs.",
  );
});

test("real data shows the dunnhumby badge", () => {
  renderBadge(false);
  expect(screen.queryByText("DEMO DATA")).not.toBeInTheDocument();
  expect(screen.getByText("DUNNHUMBY DATA")).toHaveAttribute(
    "title",
    "Data: dunnhumby, Let's Get Sort-of-Real. Aggregates for a non-commercial portfolio project; not affiliated with dunnhumby.",
  );
});
