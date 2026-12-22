"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { TABS, activeTab } from "@/lib/navigation";
import { animateSpring, type Animation } from "@/lib/motion/spring";
import { NAV_ICONS } from "./nav-icons";

/**
 * The phone's tab bar: four places and More, floating over the content.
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

  // Position is in percent of one tab. The first paint is placed by style;
  // after that only the spring writes it, from wherever the pill is now.
  const [initial] = useState(active);
  const pill = useRef<HTMLSpanElement>(null);
  const at = useRef(active * 100);
  const motion = useRef<Animation | null>(null);

  useEffect(() => {
    const to = active * 100;
    const velocity = motion.current?.stop().v ?? 0;
    motion.current = null;
    if (at.current === to) return;
    motion.current = animateSpring({
      from: at.current,
      to,
      velocity,
      onUpdate: (x) => {
        at.current = x;
        if (pill.current) pill.current.style.transform = `translateX(${x}%)`;
      },
      onDone: () => {
        motion.current = null;
      },
    });
  }, [active]);

  return (
    <nav
      aria-label="Tabs"
      data-slot="tab-bar"
      data-no-pull
      className="tab-bar bar-material lg:hidden"
      style={{ viewTransitionName: "app-tabs" }}
    >
      <span
        ref={pill}
        aria-hidden
        className="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/5)] rounded-full bg-foreground/10"
        style={{ transform: `translateX(${initial * 100}%)` }}
      />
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
              "relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-full transition-[color,scale] duration-150 active:scale-95",
              selected ? "text-primary" : "text-muted-foreground"
            )}
          >
            <Icon aria-hidden className="size-[22px]" strokeWidth={selected ? 2.25 : 1.9} />
            <span className="max-w-full truncate text-[10px] max-[359px]:text-[9.5px] leading-3 font-semibold tracking-[-0.025em]">{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
