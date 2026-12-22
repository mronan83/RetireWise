"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { TABS, activeTab } from "@/lib/navigation";
import { NAV_ICONS } from "./nav-icons";

/**
 * The phone's tab bar: four places and More, along the bottom edge.
 *
 * A tap selects at once, before the page has loaded, because the page comes
 * from the server and a bar that waits for it feels broken. Tapping the tab
 * you are on goes back to the top, as it does everywhere on an iPhone.
 */
export function TabBar() {
  const pathname = usePathname();
  // A tap holds until the path changes from the one it was made on, so a
  // selection can never outlive the navigation it anticipated.
  const [tapped, setTapped] = useState<{ index: number; from: string } | null>(null);
  const active = tapped?.from === pathname ? tapped.index : activeTab(pathname);

  return (
    <nav
      aria-label="Tabs"
      data-slot="tab-bar"
      data-no-pull
      className="tab-bar lg:hidden"
      style={{ viewTransitionName: "app-tabs" }}
    >
      <div className="mx-auto grid h-full max-w-[40rem] grid-cols-5">
      {TABS.map((tab, i) => {
        const Icon = NAV_ICONS[tab.href as keyof typeof NAV_ICONS];
        const selected = i === active;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            transitionTypes={["nav-tab"]}
            aria-current={pathname === tab.href ? "page" : selected ? "true" : undefined}
            onClick={(e) => {
              // A modified click opens another window; this one stays put.
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              if (pathname === tab.href) {
                e.preventDefault();
                const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                window.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" });
                return;
              }
              setTapped({ index: i, from: pathname });
            }}
            className={cn(
              "relative flex min-w-0 flex-col items-center justify-center gap-0.5 transition-[color,opacity] duration-150 active:opacity-50",
              selected ? "text-primary" : "text-muted-foreground"
            )}
          >
            <Icon aria-hidden className="size-6" strokeWidth={selected ? 2.25 : 1.75} />
            <span className="max-w-full truncate text-[10px] max-[359px]:text-[9.5px] leading-3 font-semibold tracking-[-0.025em]">{tab.label}</span>
          </Link>
        );
      })}
      </div>
    </nav>
  );
}
