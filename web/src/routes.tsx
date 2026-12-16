import { Suspense, type ReactNode } from "react";
import { createBrowserRouter } from "react-router";
import { AppShell } from "@/components/layout/AppShell";
import { LoadingCard } from "@/components/states";
import { NAV } from "@/lib/nav";
import { ComparePage, CustomersPage, ForecastsPage, MethodologyPage, NotFoundPage, OverviewPage, RiskPage, StoresPage } from "@/pages/lazy";

const page = (element: ReactNode) => <Suspense fallback={<LoadingCard height={320} />}>{element}</Suspense>;

const built: Record<string, ReactNode> = {
  "/": <OverviewPage />,
  "/stores": <StoresPage />,
  "/forecasts": <ForecastsPage />,
  "/risk": <RiskPage />,
  "/customers": <CustomersPage />,
  "/compare": <ComparePage />,
  "/methodology": <MethodologyPage />,
};

export const router = createBrowserRouter([
  {
    path: "/",
    element: <AppShell />,
    children: [
      ...NAV.map((item) => {
        const node = built[item.to];
        if (!node) throw new Error(`No page built for nav item ${item.to}`);
        const element = page(node);
        return item.to === "/" ? { index: true, element } : { path: item.to.slice(1), element };
      }),
      { path: "*", element: page(<NotFoundPage />) },
    ],
  },
]);
