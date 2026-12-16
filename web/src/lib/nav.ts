import { BookOpen, GitCompareArrows, LayoutDashboard, LineChart, ShieldAlert, Store, Users, type LucideIcon } from "lucide-react";

export type NavItem = { to: string; label: string; title: string; icon: LucideIcon };

export const NAV: NavItem[] = [
  { to: "/", label: "Overview", title: "Executive overview", icon: LayoutDashboard },
  { to: "/stores", label: "Stores & regions", title: "Stores and regions", icon: Store },
  { to: "/forecasts", label: "Forecast accuracy", title: "Forecast accuracy", icon: LineChart },
  { to: "/risk", label: "Revenue risk", title: "Revenue risk", icon: ShieldAlert },
  { to: "/customers", label: "Customers", title: "Customers", icon: Users },
  { to: "/compare", label: "Compare stores", title: "Compare stores", icon: GitCompareArrows },
  { to: "/methodology", label: "Methodology", title: "How it works", icon: BookOpen },
];
