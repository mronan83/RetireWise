import { expect, test, type Page, type Request } from "@playwright/test";
import { enterDemoMode } from "./helpers";

/**
 * Installed on a home screen, the app has no browser reload button and no
 * native pull-to-refresh. Both of these must read the page's data again,
 * which in Next is a request for the route's server payload (an `RSC` header).
 */

const dataRequest = (page: Page) =>
  page.waitForRequest((r) => r.headers()["rsc"] === "1" && new URL(r.url()).pathname === "/dashboard", {
    timeout: 15_000,
  });

/**
 * A refresh is a request for this page's own data. A link being prefetched
 * also asks for a server payload, for another page and marked as a prefetch,
 * and on a busy machine one can arrive late; that is not a refresh.
 */
const isRefresh = (r: Request) =>
  r.headers()["rsc"] === "1" && !r.headers()["next-router-prefetch"] && new URL(r.url()).pathname === "/dashboard";

test.beforeEach(async ({ page }) => {
  await enterDemoMode(page);
  await page.goto("/dashboard", { waitUntil: "networkidle" });
});

test("the refresh button reloads the page's data", async ({ page }) => {
  const button = page.getByTestId("app-refresh");
  await expect(button).toBeVisible();
  const request = dataRequest(page);
  await button.click();
  await request;
  await expect(button).toBeEnabled();
});

/**
 * Drag a finger from y0 to y1 at the top of the page, then let go.
 *
 * Plain events carrying a `touches` list, not TouchEvent: Playwright's WebKit
 * will not let a page construct Touch objects ("Illegal constructor"), and the
 * handler reads only each touch's clientY.
 */
async function pull(page: Page, y0: number, y1: number) {
  await page.evaluate(
    ({ y0, y1 }) => {
      const target = document.querySelector("main") ?? document.body;
      const fire = (type: string, y: number, ended = false) => {
        const e = new Event(type, { bubbles: true, cancelable: true });
        const list = ended ? [] : [{ identifier: 1, clientX: 160, clientY: y }];
        Object.defineProperty(e, "touches", { value: list });
        Object.defineProperty(e, "changedTouches", { value: [{ identifier: 1, clientX: 160, clientY: y }] });
        target.dispatchEvent(e);
      };
      fire("touchstart", y0);
      for (let y = y0; y <= y1; y += 20) fire("touchmove", y);
      fire("touchend", y1, true);
    },
    { y0, y1 }
  );
}

test("pulling down from the top and letting go reloads the page's data", async ({ page }) => {
  await page.evaluate(() => window.scrollTo(0, 0));
  const request = dataRequest(page);
  await pull(page, 120, 420);
  await request;
});

test("a short pull does not refresh", async ({ page }) => {
  await page.evaluate(() => window.scrollTo(0, 0));
  let refreshed = false;
  page.on("request", (r) => {
    if (isRefresh(r)) refreshed = true;
  });
  await pull(page, 120, 160);
  await page.waitForTimeout(1_000);
  expect(refreshed, "a 40px pull should not refresh").toBe(false);
});

test("a pull on the dimmed page around an open dialog does not refresh", async ({ page }) => {
  await page.evaluate(() => window.scrollTo(0, 0));
  const dialog = page.getByRole("dialog");
  await expect(async () => {
    if (!(await dialog.isVisible())) await page.getByRole("button", { name: "Add Goal", exact: true }).first().click();
    await expect(dialog).toBeVisible({ timeout: 3_000 });
  }).toPass();
  await page.evaluate(() => window.scrollTo(0, 0));
  let refreshed = false;
  page.on("request", (r) => {
    if (isRefresh(r)) refreshed = true;
  });
  // The finger is on the page, outside the dialog, which is where the backdrop is.
  await pull(page, 120, 420);
  await expect(page.getByTestId("pull-indicator")).toHaveAttribute("aria-hidden", "true");
  await page.waitForTimeout(1_000);
  expect(refreshed, "a pull with a dialog open should not refresh").toBe(false);
  await expect(dialog).toBeVisible();
});

test("once a dialog is told to close, the page can be pulled again", async ({ page }) => {
  const dialog = page.getByRole("dialog");
  await expect(async () => {
    if (!(await dialog.isVisible())) await page.getByRole("button", { name: "Add Goal", exact: true }).first().click();
    await expect(dialog).toBeVisible({ timeout: 3_000 });
  }).toPass();
  await page.keyboard.press("Escape");
  // On a phone it is a sheet, which lets presses through while it slides away; then it is gone.
  await page.waitForFunction(() =>
    [...document.querySelectorAll('[role="dialog"]')].every((el) => getComputedStyle(el).pointerEvents === "none")
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  const request = dataRequest(page);
  await pull(page, 120, 420);
  await request;
});
