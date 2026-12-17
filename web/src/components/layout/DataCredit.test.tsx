import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { manifestFixture } from "@/test/fixtures";
import { DataCredit } from "./DataCredit";

function renderCredit(synthetic?: boolean) {
  const client = new QueryClient();
  if (synthetic !== undefined) client.setQueryData(["manifest"], { ...manifestFixture, synthetic });
  return render(
    <QueryClientProvider client={client}>
      <DataCredit />
    </QueryClientProvider>,
  );
}

test("renders nothing before the manifest loads or for demo data", () => {
  expect(renderCredit().container).toBeEmptyDOMElement();
  expect(renderCredit(true).container).toBeEmptyDOMElement();
});

test("real data credits dunnhumby with the exact wording and a safe external link", () => {
  const { container } = renderCredit(false);
  expect(container.querySelector("p")).toHaveTextContent(
    "Data: dunnhumby, Let's Get Sort-of-Real (a synthetic retail dataset), shown as aggregates for a non-commercial portfolio project. Not affiliated with or endorsed by dunnhumby.",
    { normalizeWhitespace: false },
  );
  const link = screen.getByRole("link", { name: "dunnhumby, Let's Get Sort-of-Real" });
  expect(link).toHaveAttribute("href", "https://www.dunnhumby.com/source-files/");
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
});
