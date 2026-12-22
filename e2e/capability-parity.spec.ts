import { readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { expect, test, type Page } from "@playwright/test";
import { DASHBOARD_ROUTES, enterDemoMode } from "./helpers";

/**
 * Nothing the app can do is lost in the redesign (NFR-UX-05).
 *
 * The owner approved the Apple-style overhaul on the condition that no feature
 * or capability is removed or reduced. This records, for every signed-in page,
 * what a person can act on: each link by where it goes, each button, tab and
 * switch by its name, and each form field by its label. The baseline was taken
 * from the app before the overhaul began.
 *
 * A capability may move or be renamed, which a redesign does, but only by
 * saying so in e2e/capabilities/moved.json, where a reviewer sees each one:
 * "page | kind | old name" -> "page | kind | new name", or a reason it now
 * lives elsewhere. Anything else missing fails the build.
 *
 * Run with UPDATE_CAPABILITIES=1 to rewrite the baseline. That is for adding
 * capabilities, never for removing them; the diff shows which.
 */

const BASELINE = join(__dirname, "capabilities", "baseline.json");
const MOVED = join(__dirname, "capabilities", "moved.json");

type Capability = string; // "kind: name"

async function capabilities(page: Page): Promise<Capability[]> {
  return page.evaluate(() => {
    const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
    // Figures change from run to run; a control is named by its words.
    const words = (s: string) =>
      clean(
        s
          .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, "(an id)")
          .replace(/[-+−]?\$[\d,]+(\.\d+)?|[-+−]?\d[\d,]*(\.\d+)?%?/g, "#")
      );
    const labelOf = (el: Element) => {
      const aria = el.getAttribute("aria-label");
      if (aria) return aria;
      const labelledby = el.getAttribute("aria-labelledby");
      if (labelledby) return labelledby.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
      const id = el.getAttribute("id");
      if (id) {
        const label = document.querySelector(`label[for="${CSS.escape(id)}"]`);
        if (label) return label.textContent ?? "";
      }
      const wrapping = el.closest("label");
      if (wrapping) return wrapping.textContent ?? "";
      // A drop-down shows its current value; name it by the label beside it,
      // so changing a setting does not read as losing the control.
      if (el.getAttribute("role") === "combobox") {
        let box: Element | null = el.parentElement;
        for (let i = 0; box && i < 3; i++, box = box.parentElement) {
          const label = box.querySelector("label");
          if (label?.textContent) return label.textContent;
        }
      }
      return (
        el.getAttribute("placeholder") ||
        el.getAttribute("name") ||
        el.getAttribute("title") ||
        (el as HTMLElement).innerText ||
        el.textContent ||
        ""
      );
    };
    const out = new Set<string>();
    for (const a of document.querySelectorAll("a[href]")) {
      const href = a.getAttribute("href") ?? "";
      if (href.startsWith("#")) continue;
      // An account's own page is one capability whichever account it is.
      out.add(`link: ${href.replace(/\/accounts\/[0-9a-f-]{36}/, "/accounts/:id")}`);
    }
    for (const el of document.querySelectorAll('button, [role="button"], [role="tab"], [role="switch"], [role="menuitem"]')) {
      const name = words(labelOf(el));
      if (name) out.add(`${el.getAttribute("role") ?? "button"}: ${name}`);
    }
    for (const el of document.querySelectorAll("input, select, textarea")) {
      const type = (el as HTMLInputElement).type;
      if (type === "hidden") continue;
      const name = words(labelOf(el));
      out.add(`field(${el.tagName === "INPUT" ? type : el.tagName.toLowerCase()}): ${name || "(unlabelled)"}`);
    }
    return [...out].sort();
  });
}

/**
 * Read a page once everything expected of it is there. Some controls are
 * fetched after the page loads, and on a busy machine a single early read
 * reported three of them as lost. One that really is gone still is after the
 * wait, so this costs time only when something is missing.
 */
async function read(page: Page, expected: Capability[] = []): Promise<Capability[]> {
  const until = Date.now() + 8_000;
  let found = await capabilities(page);
  while (expected.some((c) => !found.includes(c)) && Date.now() < until) {
    await page.waitForTimeout(250);
    found = await capabilities(page);
  }
  return found;
}

async function collect(
  page: Page,
  expected: Record<string, Capability[]> = {}
): Promise<Record<string, Capability[]>> {
  const all: Record<string, Capability[]> = {};
  for (const route of DASHBOARD_ROUTES) {
    await page.goto(route, { waitUntil: "networkidle" });
    all[route] = await read(page, expected[route]);
  }
  // One account's own page stands for every account's.
  await page.goto("/accounts", { waitUntil: "networkidle" });
  const first = page.locator('a[href^="/accounts/"]').first();
  if (await first.count()) {
    await page.goto((await first.getAttribute("href"))!, { waitUntil: "networkidle" });
    all["/accounts/:id"] = await read(page, expected["/accounts/:id"]);
  }
  return all;
}

test.describe("capability parity", () => {
  // Measured once, at a desktop width where the full navigation is on screen;
  // the phone layouts are covered by the layout suites.
  test.skip(({ browserName }) => browserName !== "chromium", "measured once, in Chromium");
  test.use({ viewport: { width: 1280, height: 900 } });

  test("every page keeps everything a person could do before the redesign", async ({ page }) => {
    test.setTimeout(180_000);
    await enterDemoMode(page);

    if (process.env.UPDATE_CAPABILITIES === "1") {
      const now = await collect(page);
      writeFileSync(BASELINE, JSON.stringify(now, null, 2) + "\n");
      return;
    }

    const baseline = JSON.parse(readFileSync(BASELINE, "utf8")) as Record<string, Capability[]>;
    const moved = JSON.parse(readFileSync(MOVED, "utf8")) as Record<string, string>;
    // What was moved away on purpose is not worth waiting for.
    const stays = Object.fromEntries(
      Object.entries(baseline).map(([route, caps]) => [route, caps.filter((c) => !moved[`${route} | ${c}`])])
    );
    const now = await collect(page, stays);
    const present = new Set(Object.entries(now).flatMap(([route, caps]) => caps.map((c) => `${route} | ${c}`)));
    const missing: string[] = [];
    for (const [route, caps] of Object.entries(baseline)) {
      for (const cap of caps) {
        const key = `${route} | ${cap}`;
        if (present.has(key)) continue;
        const to = moved[key];
        // A move must name where it went, and that must exist; a reason that
        // is not a location is accepted only when it says why in words.
        if (to && (present.has(to) || to.startsWith("because "))) continue;
        missing.push(key);
      }
    }
    expect(
      missing,
      `These capabilities existed before the redesign and are gone. Restore them, or record where each moved in e2e/capabilities/moved.json:\n${missing.join("\n")}`
    ).toEqual([]);
  });
});
