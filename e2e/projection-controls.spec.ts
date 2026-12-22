import { expect, test, type Page } from "@playwright/test";
import { enterDemoMode } from "./helpers";

/**
 * Changing a projection control changes what is on screen, and a withdrawal
 * limit that overrides the others says so.
 *
 * The rules are checked in scripts/test-projection-controls.ts. This drives
 * the real controls on a phone, with a glide path and a limit on, which is
 * the combination that left the owner changing settings and seeing nothing.
 */

const strip = (page: Page) => page.locator(".sticky-under-header");
const sheet = (page: Page) => page.locator('[data-slot="sheet-content"]');

async function change(page: Page, row: RegExp, act: () => Promise<void>) {
  const before = await strip(page).innerText();
  await page.getByRole("button", { name: row }).first().click();
  await expect(sheet(page)).toBeVisible();
  await act();
  await expect(strip(page), `${row}: nothing on screen changed`).not.toHaveText(before, { useInnerText: true });
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);
}

test("every control moves the result, even with a glide path and a limit on", async ({ page }) => {
  test.setTimeout(90_000);
  await enterDemoMode(page);
  await page.goto("/projections", { waitUntil: "networkidle" });
  await expect(strip(page)).toContainText("Spending covered");

  await page.getByText("More assumptions").click();
  await page.getByRole("switch").nth(1).click(); // Catch-up contributions, then the glide path.

  await change(page, /^Market scenario/, () => sheet(page).getByRole("button", { name: /^Conservative/ }).click());
  await change(page, /^Spending/, () => sheet(page).getByPlaceholder(/Unlimited/).fill("60000"));

  // The plan lasts only because it spends less, and the page says which setting did it.
  await expect(page.getByText("Only by spending less")).toBeVisible();
  const notice = page.getByRole("status").filter({ hasText: "withdrawal limit" });
  await expect(notice).toContainText("Your $60,000 a year withdrawal limit is deciding this result");
  await expect(strip(page)).toContainText(/Pays \d+% of spending/);

  await change(page, /^Social Security/, () => sheet(page).getByRole("slider").first().press("End"));
  // A limit this low holds every method to the same withdrawal, and the sheet says so.
  await page.getByRole("button", { name: /^Withdrawal method/ }).click();
  await expect(sheet(page)).toContainText("$60,000 a year withdrawal limit is holding this back");
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);

  // One tap takes the limit off, and one puts it back.
  await page.getByRole("button", { name: "Remove limit" }).click();
  await expect(notice).toContainText("Withdrawal limit removed");
  await change(page, /^Withdrawal method/, () => sheet(page).getByRole("button", { name: /^Rate-Based/ }).click());
  await page.getByRole("button", { name: "Put back $60K" }).click();
  await page.getByRole("button", { name: /^Spending/ }).first().click();
  await expect(sheet(page).getByPlaceholder(/Unlimited/)).toHaveValue("60000");
});
