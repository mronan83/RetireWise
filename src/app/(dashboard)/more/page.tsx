import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { GROUP_LABELS, MORE_GROUPS, type NavHref } from "@/lib/navigation";
import { NAV_ICONS } from "@/components/app/nav-icons";

export const metadata: Metadata = { title: "More — RetireWise" };

/**
 * Every destination without a tab of its own, in the grouped lists an iPhone
 * uses. A page rather than a menu, so it can be scrolled, returned to and
 * linked to like any other.
 */
export default function MorePage() {
  return (
    <div className="space-y-6">
      <h1 className="page-title">More</h1>
      {MORE_GROUPS.map(({ group, items }) => (
        <section key={group} aria-labelledby={`more-${group}`}>
          <h2 id={`more-${group}`} className="mb-1.5 px-4 text-sm font-medium text-muted-foreground">
            {GROUP_LABELS[group]}
          </h2>
          <ul className="overflow-hidden rounded-xl bg-card">
            {items.map((item) => {
              const Icon = NAV_ICONS[item.href as NavHref];
              return (
                <li key={item.href} className="group/row">
                  <Link
                    href={item.href}
                    transitionTypes={["nav-forward"]}
                    className="flex min-h-12 items-center gap-3 pl-4 transition-colors active:bg-muted"
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
                      <Icon aria-hidden className="size-4" />
                    </span>
                    {/* The rule starts at the label, not the icon. */}
                    <span className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 border-b py-2.5 pr-4 group-last/row:border-b-0">
                      {item.label}
                      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground/60" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
