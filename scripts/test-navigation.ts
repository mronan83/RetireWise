/**
 * The one list behind the sidebar, the tab bar and the More page: every
 * destination is reachable on a phone, exactly once, and each page knows
 * which tab it belongs to and where back goes.
 */
import { existsSync } from "fs";
import { MORE_GROUPS, NAV_ITEMS, TABS, activeTab, isWithin, parentOf } from "../src/lib/navigation";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok || !detail ? "" : ` — ${detail}`}`);
  if (!ok) failures++;
}

const tab = (p: string) => TABS[activeTab(p)].label;
const listed = MORE_GROUPS.flatMap((g) => g.items.map((i) => i.href));
const reachable = [...TABS.map((t) => t.href).filter((h) => h !== "/more"), ...listed];

check("five tabs, the last of them More", TABS.length === 5 && TABS[4].label === "More");
check(
  "every place the sidebar goes is a tab or on More, exactly once",
  reachable.length === NAV_ITEMS.length && NAV_ITEMS.every((i) => reachable.filter((h) => h === i.href).length === 1),
  reachable.join(" ")
);
const missing = [...NAV_ITEMS.map((i) => i.href), "/more"].filter((h) => !existsSync(`src/app/(dashboard)${h}/page.tsx`));
check("every one of them is a page that exists", missing.length === 0, missing.join(" "));
check("no group on More is empty", MORE_GROUPS.every((g) => g.items.length > 0));

check("a tab's own page selects it", TABS.every((t) => tab(t.href) === t.label));
check("an account's page is under Accounts", tab("/accounts/123") === "Accounts");
check("Account is not mistaken for Accounts", tab("/account") === "More" && !isWithin("/accounts", "/account"));
check("everything on More selects More", listed.every((h) => tab(h) === "More"));

check("a tab's own page has nowhere to go back to", TABS.every((t) => parentOf(t.href) === null));
check("an account goes back to Accounts", parentOf("/accounts/123")?.href === "/accounts");
check("a page on More goes back to More", listed.every((h) => parentOf(h)?.href === "/more"));

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
