import { createBrowserRouter } from "react-router";
import { AppShell } from "@/components/layout/AppShell";
import { NAV } from "@/lib/nav";
import PlaceholderPage from "@/pages/PlaceholderPage";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <AppShell />,
    children: [
      ...NAV.map((item) =>
        item.to === "/"
          ? { index: true, element: <PlaceholderPage title={item.title} /> }
          : { path: item.to.slice(1), element: <PlaceholderPage title={item.title} /> },
      ),
      { path: "*", element: <PlaceholderPage title="Page not found" /> },
    ],
  },
]);
