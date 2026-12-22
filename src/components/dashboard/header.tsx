"use client";

import { UserMenu } from "./user-menu";
import { Eye } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";
import { NotificationBell } from "./notification-bell";
import { RefreshButton } from "@/components/app/app-refresh";
import { NavTitle, useBarState } from "@/components/app/nav-title";

export function DashboardHeader({
  isDemo = false,
  email = null,
}: {
  isDemo?: boolean;
  email?: string | null;
}) {
  const { scrolled, title } = useBarState();

  return (
    <header
      data-slot="nav-bar"
      data-scrolled={scrolled}
      className={cn(
        "safe-inset-top sticky top-0 z-30 flex min-h-14 items-center gap-1 border-b px-3 transition-colors duration-200 sm:gap-3 sm:px-4 lg:px-6",
        // Clear over the top of a page, a material once content is under it.
        // On the bar itself: a named element is all its children can see
        // through to, so a layer inside it would have nothing to blur.
        scrolled ? "bar-material" : "border-transparent"
      )}
      style={{ viewTransitionName: "app-bar" }}
    >
      <NavTitle title={title} />

      <RefreshButton />
      <ThemeToggle />
      {isDemo ? (
        <div className="flex items-center gap-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 px-3 py-1">
          <Eye className="h-3.5 w-3.5 text-amber-500" />
          <span className="text-xs font-medium text-amber-500">Demo</span>
        </div>
      ) : (
        <>
          <NotificationBell />
          <UserMenu email={email} />
        </>
      )}
    </header>
  );
}
