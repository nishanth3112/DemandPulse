import { Suspense, type ReactNode } from "react";
import { createBrowserRouter } from "react-router";
import { AppShell } from "@/components/layout/AppShell";
import { LoadingCard } from "@/components/states";
import { NAV } from "@/lib/nav";
import { ForecastsPage, OverviewPage, StoresPage } from "@/pages/lazy";
import PlaceholderPage from "@/pages/PlaceholderPage";

const page = (element: ReactNode) => <Suspense fallback={<LoadingCard height={320} />}>{element}</Suspense>;

const built: Record<string, ReactNode> = {
  "/": <OverviewPage />,
  "/stores": <StoresPage />,
  "/forecasts": <ForecastsPage />,
};

export const router = createBrowserRouter([
  {
    path: "/",
    element: <AppShell />,
    children: [
      ...NAV.map((item) => {
        const element = page(built[item.to] ?? <PlaceholderPage title={item.title} />);
        return item.to === "/" ? { index: true, element } : { path: item.to.slice(1), element };
      }),
      { path: "*", element: <PlaceholderPage title="Page not found" /> },
    ],
  },
]);
