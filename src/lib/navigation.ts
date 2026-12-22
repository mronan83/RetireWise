/**
 * Every signed-in destination, once.
 *
 * The desktop sidebar, the phone's tab bar and the More page all read this
 * list, so a page cannot be added to one and forgotten in another. On a phone
 * the first few are tabs and everything else is on More, which puts every
 * page the sidebar reaches one or two taps away.
 */

export type NavGroup = "money" | "plan" | "app";

export type NavItem = {
  href: string;
  label: string;
  /** Which list it sits in on the More page. */
  group: NavGroup;
  /** Has its own tab on a phone. */
  tab?: true;
};

export const NAV_ITEMS = [
  { href: "/onboarding", label: "Getting set up", group: "app" },
  { href: "/dashboard", label: "Dashboard", group: "money", tab: true },
  { href: "/accounts", label: "Accounts", group: "money", tab: true },
  { href: "/holdings", label: "Holdings", group: "money" },
  { href: "/transactions", label: "Transactions", group: "money" },
  { href: "/net-worth", label: "Net Worth", group: "money", tab: true },
  { href: "/analysis", label: "AI Analysis", group: "plan" },
  { href: "/projections", label: "Projections", group: "plan", tab: true },
  { href: "/analytics", label: "Analytics", group: "plan" },
  { href: "/import", label: "Import Data", group: "money" },
  { href: "/settings", label: "Settings", group: "app" },
  { href: "/help", label: "Help", group: "app" },
  { href: "/account", label: "Account", group: "app" },
] as const satisfies readonly NavItem[];

export type NavHref = (typeof NAV_ITEMS)[number]["href"];

export const MORE = { href: "/more", label: "More" } as const;

const tabbed: readonly NavItem[] = NAV_ITEMS.filter((i: NavItem) => i.tab);

/** The phone's tab bar: the four tabs, then More. */
export const TABS: readonly { href: string; label: string }[] = [...tabbed, MORE];

export const GROUP_LABELS: Record<NavGroup, string> = {
  money: "Your money",
  plan: "Your plan",
  app: "RetireWise",
};

/** What the More page lists: every destination without a tab, by group. */
export const MORE_GROUPS: { group: NavGroup; items: NavItem[] }[] = (
  Object.keys(GROUP_LABELS) as NavGroup[]
).map((group) => ({
  group,
  items: NAV_ITEMS.filter((i: NavItem) => i.group === group && !i.tab),
}));

/** Whether a path is a destination or a page beneath it. "/accounts" does not claim "/account". */
export function isWithin(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Which tab a page belongs to. Anything without a tab of its own is under More. */
export function activeTab(pathname: string): number {
  const own = TABS.findIndex((t) => isWithin(pathname, t.href));
  return own >= 0 ? own : TABS.length - 1;
}

/** Where the phone's back button goes, or null on a tab's own page. */
export function parentOf(pathname: string): { href: string; label: string } | null {
  if (TABS.some((t) => t.href === pathname)) return null;
  return TABS[activeTab(pathname)];
}
