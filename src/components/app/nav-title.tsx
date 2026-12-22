"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { parentOf } from "@/lib/navigation";

/**
 * What the navigation bar needs to know about the page beneath it: whether
 * content is under the bar, and the page's title once its large one has
 * scrolled out of sight. Read from the page's own heading, so no page has to
 * pass its title up.
 */
export function useBarState(): { scrolled: boolean; title: string | null } {
  const pathname = usePathname();
  const [state, setState] = useState<{ scrolled: boolean; title: string | null }>({
    scrolled: false,
    title: null,
  });

  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const heading = document.querySelector("main h1");
      const bar = document.querySelector('[data-slot="nav-bar"]');
      const gone =
        heading && bar && heading.getBoundingClientRect().bottom <= bar.getBoundingClientRect().bottom;
      const scrolled = window.scrollY > 2;
      const title = gone ? heading.textContent?.trim() || null : null;
      setState((s) => (s.scrolled === scrolled && s.title === title ? s : { scrolled, title }));
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    queue();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, [pathname]);

  return state;
}

/** The phone's back button and collapsed title. A desktop has the sidebar and needs neither. */
export function NavTitle({ title }: { title: string | null }) {
  const parent = parentOf(usePathname());

  return (
    <div className="flex min-w-0 flex-1 items-center lg:invisible">
      {parent && (
        <Link
          href={parent.href}
          transitionTypes={["nav-back"]}
          aria-label={`Back to ${parent.label}`}
          className="-ml-2 flex h-11 shrink-0 items-center pr-2 text-primary transition-opacity active:opacity-50"
        >
          <ChevronLeft aria-hidden className="size-7" strokeWidth={2.2} />
          {/* Gives its room to the title once there is one, as iOS does. */}
          <span aria-hidden className={cn("text-[17px]", title && "sr-only")}>
            {parent.label}
          </span>
        </Link>
      )}
      {/* The page's own h1 is still there for a screen reader. */}
      <span
        aria-hidden
        data-slot="nav-title"
        className={cn(
          "truncate text-[17px] font-semibold transition-opacity duration-200",
          title ? "opacity-100" : "opacity-0"
        )}
      >
        {title}
      </span>
    </div>
  );
}
