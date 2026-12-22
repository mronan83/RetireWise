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
        "nav-bar sticky top-0 z-30 flex items-center gap-1 border-b bg-background px-3 transition-[border-color] duration-200 sm:gap-3 sm:px-4 lg:px-6",
        // The page's own colour, so the bar is unseen until content is under it.
        !scrolled && "border-transparent"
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
