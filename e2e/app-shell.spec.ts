import { expect, test, type Page } from "@playwright/test";
import { DASHBOARD_ROUTES, enterDemoMode } from "./helpers";

/**
 * The phone's app shell: a tab bar, a More page and a navigation bar in place
 * of the menu button (ADR-035). What the menu reached has to stay reachable,
 * and a bar that floats over the page must never cover the end of it.
 */

const tabs = (page: Page) => page.locator('[data-slot="tab-bar"]');
const tab = (page: Page, name: string) => tabs(page).getByRole("link", { name, exact: true });

test.beforeEach(async ({ page }) => {
  await enterDemoMode(page);
});

test("the tab bar is on screen, and every tab is big enough to hit", async ({ page }) => {
  await expect(tabs(page)).toBeVisible();
  const view = page.viewportSize()!;
  const bar = (await tabs(page).boundingBox())!;
  expect(bar.x).toBeGreaterThanOrEqual(0);
  expect(bar.x + bar.width).toBeLessThanOrEqual(view.width);
  expect(bar.y + bar.height, "the bar runs off the bottom").toBeLessThanOrEqual(view.height);

  const links = await tabs(page).getByRole("link").all();
  expect(links).toHaveLength(5);
  for (const link of links) {
    const box = (await link.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    const cut = await link.locator("span").evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(cut, `the label "${await link.textContent()}" is cut short`).toBe(false);
  }
});

test("every page the menu reached is one or two taps away", async ({ page }) => {
  test.setTimeout(120_000);
  const direct = await tabs(page).getByRole("link").evaluateAll((els) => els.map((e) => e.getAttribute("href")!));
  await tab(page, "More").click();
  await page.waitForURL("**/more");
  const more = await page.locator("main ul a").evaluateAll((els) => els.map((e) => e.getAttribute("href")!));
  const reached = new Set([...direct, ...more]);
  expect(DASHBOARD_ROUTES.filter((r) => !reached.has(r)), "pages no tab or list leads to").toEqual([]);

  // And one of them by hand, there and back.
  await page.locator('main ul a[href="/settings"]').click();
  await page.waitForURL("**/settings");
  await expect(tab(page, "More")).toHaveAttribute("aria-current", "true");
  await page.getByRole("link", { name: "Back to More" }).click();
  await page.waitForURL("**/more");
  await expect(page.getByRole("link", { name: /^Back to/ })).toHaveCount(0);
});

test("a tab goes to its page and shows as selected", async ({ page }) => {
  await expect(tab(page, "Dashboard")).toHaveAttribute("aria-current", "page");
  await tab(page, "Projections").click();
  await page.waitForURL("**/projections");
  await expect(tab(page, "Projections")).toHaveAttribute("aria-current", "page");
  await expect(tab(page, "Dashboard")).not.toHaveAttribute("aria-current");
});

test("the title moves into the bar as the page scrolls, and the tab returns to the top", async ({ page }) => {
  await page.goto("/settings", { waitUntil: "networkidle" });
  const bar = page.locator('[data-slot="nav-bar"]');
  const title = page.locator('[data-slot="nav-title"]');
  await expect(bar).toHaveAttribute("data-scrolled", "false");
  await expect(title).toHaveText("");
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect(bar).toHaveAttribute("data-scrolled", "true");
  await expect(title).toHaveText("Settings");

  await page.goto("/dashboard", { waitUntil: "networkidle" });
  await page.evaluate(() => window.scrollTo(0, 600));
  await expect(title).toHaveText("Dashboard");
  await tab(page, "Dashboard").click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(title).toHaveText("");
});

test("the end of a page scrolls clear of the tab bar", async ({ page }) => {
  for (const route of ["/dashboard", "/more", "/settings", "/help"]) {
    await page.goto(route, { waitUntil: "networkidle" });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
    const { last, bar } = await page.evaluate(() => {
      const main = document.querySelector("main")!;
      const floor = main.getBoundingClientRect().bottom - parseFloat(getComputedStyle(main).paddingBottom);
      return { last: floor, bar: document.querySelector('[data-slot="tab-bar"]')!.getBoundingClientRect().top };
    });
    expect(last, `${route}: the tab bar covers the end of the page`).toBeLessThanOrEqual(bar);
  }
});

test("pages change through a transition that says which way", async ({ page }) => {
  // The browser's own API, asked for by React. The flag behind it is
  // experimental in Next, so this is what notices if an upgrade drops it.
  const supported = await page.evaluate(() => {
    const doc = document as unknown as { startViewTransition?: (o: unknown) => unknown };
    if (!doc.startViewTransition) return false;
    const seen: string[] = [];
    (window as unknown as { seen: string[] }).seen = seen;
    const real = doc.startViewTransition.bind(document);
    doc.startViewTransition = (o) => {
      seen.push(...((o as { types?: string[] })?.types ?? []));
      return real(o);
    };
    return true;
  });
  await tab(page, "More").click();
  await page.waitForURL("**/more");
  await page.locator('main ul a[href="/help"]').click();
  await page.waitForURL("**/help");
  await page.getByRole("link", { name: "Back to More" }).click();
  await page.waitForURL("**/more");
  if (!supported) return;
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { seen: string[] }).seen))
    .toEqual(["nav-tab", "nav-forward", "nav-back"]);
});

test("a wide screen keeps the sidebar and has no tab bar", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(tabs(page)).toBeHidden();
  await expect(page.locator("aside").getByRole("link", { name: "Settings" })).toBeVisible();
  await page.goto("/settings", { waitUntil: "networkidle" });
  await expect(page.locator('[aria-label="Back to More"]')).toBeHidden();
});
