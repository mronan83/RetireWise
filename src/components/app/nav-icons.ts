import {
  ArrowRightLeft,
  BarChart3,
  Brain,
  Calculator,
  CircleEllipsis,
  HelpCircle,
  Landmark,
  LayoutDashboard,
  LineChart,
  ListChecks,
  Settings,
  Upload,
  UserCircle,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { MORE, NavHref } from "@/lib/navigation";

/** One icon per destination. A destination without one does not compile. */
export const NAV_ICONS: Record<NavHref | typeof MORE.href, LucideIcon> = {
  "/onboarding": ListChecks,
  "/dashboard": LayoutDashboard,
  "/accounts": Wallet,
  "/holdings": BarChart3,
  "/transactions": ArrowRightLeft,
  "/net-worth": Landmark,
  "/analysis": Brain,
  "/projections": LineChart,
  "/analytics": Calculator,
  "/import": Upload,
  "/settings": Settings,
  "/help": HelpCircle,
  "/account": UserCircle,
  "/more": CircleEllipsis,
};
