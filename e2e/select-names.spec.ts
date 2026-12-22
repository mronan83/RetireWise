import { expect, test, type Page } from "@playwright/test";
import { enterDemoMode } from "./helpers";

/**
 * A closed drop-down names what is chosen (#91).
 *
 * Every one of them printed the value it stores instead: the quick import
 * showed an account's database id, so nobody could tell whose holdings a file
 * was about to replace, and Settings showed `married_filing_jointly`. Each
 * form is opened here, because the name was right all along in the list and
 * wrong only while the list was closed.
 */

const TRIGGER = '[data-slot="select-trigger"]:visible';
const VALUE = '[data-slot="select-value"]';

/** Go to a page and wait until its buttons answer. */
const open = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });

/** Open each drop-down in turn and compare the choice in its list with what it shows closed. */
async function expectNamed(page: Page, where: string, scope = "body", atLeast = 1) {
  const triggers = page.locator(scope).locator(TRIGGER);
  await expect(triggers.first(), `${where}: no drop-down found`).toBeVisible();
  const n = await triggers.count();
  expect(n, `${where}: fewer drop-downs than expected`).toBeGreaterThanOrEqual(atLeast);

  const width = page.viewportSize()!.width;
  for (let i = 0; i < n; i++) {
    const trigger = triggers.nth(i);
    const shown = (await trigger.locator(VALUE).innerText()).trim();
    await trigger.click();
    const list = page.locator('[data-slot="select-content"]:visible');
    await expect(list).toHaveCount(1);
    await expect(list).toBeVisible();
    const chosen = list.locator('[role="option"][aria-selected="true"]');
    await expect(chosen, `${where}: "${shown}" is not in its own list`).toHaveCount(1);
    expect(shown, `${where}: a drop-down shows its stored value`).toBe((await chosen.innerText()).trim());

    const box = (await list.boundingBox())!;
    expect(box.x, `${where}: the list for "${shown}" starts off screen`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `${where}: the list for "${shown}" ends off screen`).toBeLessThanOrEqual(width);
    const cut = await list.getByRole("option").evaluateAll((els) =>
      els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent)
    );
    expect(cut, `${where}: names cut short in the list`).toEqual([]);

    await page.keyboard.press("Escape");
    await expect(list).toHaveCount(0);
  }
}

const DIALOG = '[data-slot="dialog-content"]';

test.beforeEach(async ({ page }) => {
  test.setTimeout(90_000);
  await enterDemoMode(page);
});

test("the quick import names the account a file will replace", async ({ page }) => {
  await open(page, "/accounts");
  const picker = page.getByRole("combobox", { name: "Account to import into" });
  await expect(picker).toBeVisible();
  await expect(picker).not.toHaveText(/[0-9a-f]{8}-[0-9a-f]{4}/);
  await expectNamed(page, "quick import");

  // And it follows the choice.
  await picker.click();
  const other = page.locator('[role="option"][aria-selected="false"]').first();
  const name = (await other.innerText()).trim();
  await other.click();
  await expect(picker.locator(VALUE)).toHaveText(name);
});

test("Settings and the import page", async ({ page }) => {
  await open(page, "/settings");
  // On a phone this section starts closed.
  const section = page.getByRole("button", { name: /Household & Retirement Preferences/ });
  if (!(await page.getByText("Tax Filing Status").isVisible())) await section.click();
  await expect(page.getByText("Tax Filing Status")).toBeVisible();
  await expectNamed(page, "settings", "body", 4);
  await open(page, "/import");
  await expectNamed(page, "import", "body", 2);
});

test("adding an account or a holding", async ({ page }) => {
  await open(page, "/accounts");
  await page.getByRole("button", { name: /add account/i }).first().click();
  await page.getByRole("button", { name: /add manually/i }).click();
  await expectNamed(page, "add account", DIALOG, 3);
  await open(page, "/holdings");
  await page.getByRole("button", { name: /add holding/i }).first().click();
  await expectNamed(page, "add holding", DIALOG, 2);
});

test("adding and editing a contribution", async ({ page }) => {
  await open(page, "/settings");
  await page.getByRole("button", { name: /add contribution/i }).first().click();
  // A fixed amount is what brings up the frequency.
  await page.locator(DIALOG).getByRole("combobox").filter({ hasText: "Percentage of salary" }).click();
  await page.getByRole("option", { name: "Fixed dollar amount" }).click();
  await expectNamed(page, "add contribution", DIALOG, 4);

  await open(page, "/settings");
  await page.locator("button:has(svg.lucide-pencil)").first().click();
  await expectNamed(page, "edit contribution", DIALOG, 3);
});

for (const [button, count] of [["Add Property", 1], ["Add Cash", 2], ["Add Debt", 3], ["Add Vehicle", 3]] as const) {
  test(`net worth: ${button}`, async ({ page }) => {
    await open(page, "/net-worth");
    await page.getByRole("button", { name: button }).first().click();
    await expectNamed(page, button, DIALOG, count);
  });
}

test("the glide path's risk levels", async ({ page }) => {
  await open(page, "/projections");
  await page.getByText("More assumptions").click();
  const toggle = page.getByRole("switch").nth(1); // Catch-up contributions, then the glide path.
  if (!(await toggle.isChecked())) await toggle.click();
  await expect(page.getByText("Starting Risk Level")).toBeVisible();
  await expectNamed(page, "glide path", "body", 2);
});

test("adding a contribution from an account's own page", async ({ page }) => {
  await open(page, "/accounts");
  const accounts = await page
    .locator('main a[href^="/accounts/"]')
    .evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute("href")!))]);
  const add = page.getByRole("button", { name: /^(add contribution|add another)$/i });
  for (const href of accounts) {
    await open(page, href);
    if (await add.first().isVisible()) break;
  }
  await add.first().click();
  await page.locator(DIALOG).getByRole("combobox").filter({ hasText: "% of salary" }).click();
  await page.getByRole("option", { name: "Fixed dollar amount" }).click();
  await expectNamed(page, "account contribution", DIALOG, 2);
});
