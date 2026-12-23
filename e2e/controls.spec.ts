import { expect, test, type Locator, type Page } from "@playwright/test";
import { atRest, enterDemoMode } from "./helpers";

/**
 * The controls the redesign changed (#86, ADR-033): a choice of two is a
 * segmented control with both in view, and a switch is the browser's own.
 *
 * Neither may change what a form sends. Each is driven here as a person
 * would, by pointer and by keyboard, and the form is then asked what it
 * would post. Nothing is saved.
 */

const DIALOG = '[role="dialog"]';

/** What the form holding `inside` would post under `name`: its value, or null when it would post nothing. */
const posted = (inside: Locator, name: string) =>
  inside.evaluate((el, name) => new FormData(el.closest("form")!).get(name) as string | null, name);

async function addContribution(page: Page) {
  await page.goto("/settings", { waitUntil: "networkidle" });
  const dialog = page.locator(DIALOG);
  await expect(async () => {
    if (!(await dialog.isVisible())) await page.getByRole("button", { name: "Add Contribution", exact: true }).first().click();
    await expect(dialog).toBeVisible({ timeout: 3_000 });
  }).toPass();
  return dialog;
}

test.beforeEach(async ({ page }) => {
  await enterDemoMode(page);
});

test("a segmented control posts what the drop-down posted and shows the same fields", async ({ page }) => {
  const dialog = await addContribution(page);
  const how = dialog.getByRole("radiogroup", { name: "How do you contribute?", exact: true });
  const percent = how.getByRole("radio", { name: "Percentage of salary", exact: true });
  const fixed = how.getByRole("radio", { name: "Fixed dollar amount", exact: true });

  // As it opens: a percentage, and the field a percentage needs.
  await expect(how.getByRole("radio")).toHaveCount(2);
  await expect(percent).toBeChecked();
  await expect(fixed).not.toBeChecked();
  expect(await posted(how, "contributionMethod")).toBe("percent_of_salary");
  await expect(dialog.locator('input[name="contributionPercent"]')).toBeVisible();
  await expect(dialog.locator('input[name="contributionAmount"]')).toHaveCount(0);

  // The other choice swaps in the amount and its frequency, as it always did.
  await fixed.click();
  await expect(fixed).toBeChecked();
  await expect(percent).not.toBeChecked();
  expect(await posted(how, "contributionMethod")).toBe("fixed_amount");
  await expect(dialog.locator('input[name="contributionAmount"]')).toBeVisible();
  await expect(dialog.locator('input[name="contributionPercent"]')).toHaveCount(0);
  await expect(dialog.getByText("Frequency", { exact: true })).toBeVisible();
});

test("arrow keys move a segmented control's choice", async ({ page }) => {
  const dialog = await addContribution(page);
  const how = dialog.getByRole("radiogroup", { name: "How do you contribute?", exact: true });
  const percent = how.getByRole("radio", { name: "Percentage of salary", exact: true });
  const fixed = how.getByRole("radio", { name: "Fixed dollar amount", exact: true });

  // Tab stops on the chosen segment only, as a group of radios does.
  await expect(percent).toHaveAttribute("tabindex", "0");
  await expect(fixed).toHaveAttribute("tabindex", "-1");

  await percent.focus();
  await page.keyboard.press("ArrowRight");
  await expect(fixed).toBeChecked();
  await expect(fixed).toBeFocused();
  expect(await posted(how, "contributionMethod")).toBe("fixed_amount");
  await expect(dialog.locator('input[name="contributionAmount"]')).toBeVisible();

  await page.keyboard.press("ArrowLeft");
  await expect(percent).toBeChecked();
  await expect(percent).toBeFocused();
  expect(await posted(how, "contributionMethod")).toBe("percent_of_salary");

  // Past the end it comes round again, and Home and End go to the ends.
  await page.keyboard.press("ArrowLeft");
  await expect(fixed).toBeChecked();
  await page.keyboard.press("Home");
  await expect(percent).toBeChecked();
  await page.keyboard.press("End");
  await expect(fixed).toBeChecked();
  await expect(fixed).toBeFocused();
});

test("a segmented control shows every word on the narrowest phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const whole = async (where: string) => {
    const groups = page.locator(DIALOG).getByRole("radiogroup");
    await expect(groups.first(), `${where}: no segmented control`).toBeVisible();
    const problems = await groups.evaluateAll((els) =>
      els.flatMap((group) => {
        const out: string[] = [];
        const g = group.getBoundingClientRect();
        if (g.left < 0 || g.right > innerWidth + 0.5) out.push("the control runs off the screen");
        for (const radio of group.querySelectorAll('[role="radio"]')) {
          const r = radio.getBoundingClientRect();
          const name = `"${radio.textContent}"`;
          if (radio.scrollWidth > radio.clientWidth + 1 || radio.scrollHeight > radio.clientHeight + 1) out.push(`${name} is cut short`);
          if (r.left < g.left - 0.5 || r.right > g.right + 0.5) out.push(`${name} spills out of the control`);
          if (r.height < 32) out.push(`${name} is ${r.height}px tall, too small to press`);
        }
        return out;
      })
    );
    expect(problems, where).toEqual([]);
  };

  // The longest wording there is: two segments of three words each.
  await addContribution(page);
  await whole("add contribution");

  // The narrowest place there was: half a row, beside another field, where
  // "Spouse" did not fit. Each of these forms has an owner.
  for (const add of ["Add Property", "Add Cash Account", "Add Debt", "Add Vehicle"]) {
    await page.goto("/net-worth", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: add, exact: true }).first().click();
    await whole(add);
    await expect(page.locator(DIALOG).getByRole("radiogroup", { name: "Owner", exact: true }).getByRole("radio")).toHaveText(["Mine", "Spouse"]);
  }

  await page.goto("/holdings", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Edit basis", exact: true }).first().click();
  await whole("cost basis");
  await expect(page.locator(DIALOG).getByRole("radiogroup").getByRole("radio")).toHaveText(["Total cost", "Per share"]);
});

test("a switch is the browser's own, turns by press, by label and by key, and posts on", async ({ page }) => {
  await page.goto("/settings", { waitUntil: "networkidle" });
  // On a phone this section starts closed.
  const retired = page.getByRole("switch", { name: "Spouse is already retired", exact: true });
  if (!(await retired.isVisible())) await page.getByRole("button", { name: /Household & Retirement Preferences/ }).click();
  await expect(retired).toBeVisible();

  // One real tick box that says it is a switch, to Safari and to everyone else.
  expect(await retired.evaluate((el) => [el.tagName, (el as HTMLInputElement).type, el.getAttribute("role"), el.hasAttribute("switch")])).toEqual([
    "INPUT",
    "checkbox",
    "switch",
    true,
  ]);
  // And nothing beside it standing in for it.
  await expect(page.locator('input[name="spouseIsRetired"]')).toHaveCount(1);

  await retired.setChecked(false);
  expect(await posted(retired, "spouseIsRetired"), "off posts nothing").toBeNull();

  await retired.click();
  await expect(retired).toBeChecked();
  expect(await posted(retired, "spouseIsRetired")).toBe("on");

  // Its label names it and turns it.
  await page.locator("label", { hasText: "Spouse is already retired" }).click();
  await expect(retired).not.toBeChecked();
  expect(await posted(retired, "spouseIsRetired")).toBeNull();

  await retired.focus();
  await page.keyboard.press("Space");
  await expect(retired).toBeChecked();
  expect(await posted(retired, "spouseIsRetired")).toBe("on");
});

test("a switch in a dialog still shows what it controls, and can be pressed where it is", async ({ page }) => {
  await page.goto("/net-worth", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Add Vehicle" }).first().click();
  const dialog = page.locator(DIALOG);
  // It had no name before; its label gives it one now.
  const loan = dialog.getByRole("switch", { name: "This vehicle has a loan", exact: true });
  await expect(loan).toBeVisible();
  await expect(loan).not.toBeChecked();
  await expect(dialog.locator('input[name="loanBalance"]')).toHaveCount(0);

  // Its size is the browser's business where the browser draws it; that it is on the screen is ours.
  const box = (await loan.boundingBox())!;
  expect(box.x, "the switch runs off the screen").toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, "the switch runs off the screen").toBeLessThanOrEqual(page.viewportSize()!.width);

  await dialog.locator("label", { hasText: "This vehicle has a loan" }).click();
  await expect(loan).toBeChecked();
  await expect(dialog.locator('input[name="loanBalance"]')).toBeVisible();

  await loan.click();
  await expect(loan).not.toBeChecked();
  await expect(dialog.locator('input[name="loanBalance"]')).toHaveCount(0);
});

test("the projection switches have names", async ({ page }) => {
  await page.goto("/projections", { waitUntil: "networkidle" });
  await page.getByText("More assumptions").click();
  const catchUp = page.getByRole("switch", { name: /^Catch-Up Contributions/ });
  const glide = page.getByRole("switch", { name: /^Risk Glide Path/ });
  await expect(catchUp).toBeVisible();
  await expect(glide).toBeVisible();
  // Turning the glide path on brings up its risk levels, as before.
  await glide.setChecked(true);
  await expect(page.getByText("Starting Risk Level")).toBeVisible();
  await glide.setChecked(false);
  await expect(page.getByText("Starting Risk Level")).toHaveCount(0);
});

/** Fill what Add Contribution requires, so that a submit would go through to the server. */
async function fillContribution(dialog: Locator) {
  await dialog.locator('input[name="label"]').fill("A test contribution");
  await dialog.locator('input[name="contributionPercent"]').fill("6");
}

test("Enter on a switch turns it and does not submit the form", async ({ page }) => {
  const dialog = await addContribution(page);
  await fillContribution(dialog);
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });

  const match = dialog.getByRole("switch", { name: "Employer match", exact: true });
  await expect(match).not.toBeChecked();
  await match.focus();
  await page.keyboard.press("Enter");
  await expect(match).toBeChecked();
  await expect(dialog.locator('input[name="employerMatchRate"]')).toBeVisible();
  expect(await posted(match, "hasEmployerMatch")).toBe("on");

  await page.keyboard.press("Enter");
  await expect(match).not.toBeChecked();
  expect(await posted(match, "hasEmployerMatch")).toBeNull();

  // Nothing was sent, and the form is still open and unsaved.
  await page.waitForTimeout(500);
  expect(posts, "pressing Enter on a switch submitted the form").toEqual([]);
  await expect(dialog.locator('input[name="label"]')).toHaveValue("A test contribution");
});

test("a switch stays as it was set when a save fails", async ({ page }) => {
  // Demo mode refuses every write, so this save fails, and a form resets its
  // fields when its action returns. The switch must not go back to off while
  // the fields it brought up stay on screen.
  const dialog = await addContribution(page);
  await fillContribution(dialog);
  const match = dialog.getByRole("switch", { name: "Employer match", exact: true });
  await match.setChecked(true);
  await dialog.locator('input[name="employerMatchRate"]').fill("1");
  expect(await posted(match, "hasEmployerMatch")).toBe("on");

  await dialog.getByRole("button", { name: "Add Contribution", exact: true }).click();
  await expect(dialog.locator(".text-destructive").first(), "the save was expected to be refused").toBeVisible();
  await expect(dialog.getByRole("button", { name: "Add Contribution", exact: true })).toBeEnabled();
  await page.waitForTimeout(300);

  await expect(dialog.locator('input[name="employerMatchRate"]')).toBeVisible();
  await expect(match).toBeChecked();
  expect(await posted(match, "hasEmployerMatch"), "a second save would post the switch as off").toBe("on");
});

/* ───────────── inside a sheet, which is what a dialog is on a phone ───────────── */

/** How far below its resting place a sheet is drawn. */
const sheetOffset = (sheet: Locator) => sheet.evaluate((el) => Math.round(el.getBoundingClientRect().bottom - window.innerHeight));

/**
 * Wait for a sheet to be resting on the bottom edge, as e2e/sheets.spec.ts
 * does. A sheet arrives on a spring that moves at most a thirtieth of a
 * second's worth a frame, so where frames are slow (WebKit drawing an
 * iPhone 13 at three times scale in CI) it is still a pixel or two short
 * for seconds after it looks still. Read once, that is a false alarm.
 */
const rests = (sheet: Locator, why: string) => expect.poll(() => sheetOffset(sheet), why).toBe(0);

/**
 * A finger dragged from the middle of `from`, as the Pointer Events the sheet
 * listens for (e2e/sheets.spec.ts does the same: Playwright's WebKit will not
 * build a Touch). Moves are spaced in real time, since speed decides what
 * letting go does. Such events move a sheet; they never press anything.
 * The fields are those of the finger in e2e/sheets.spec.ts (pointer id 0,
 * pressed while down), which is not exported.
 *
 * Returns the furthest the sheet was from where it began while the finger
 * was down, in pixels.
 */
async function drag(from: Locator, dx: number, dy: number, hold = 0): Promise<number> {
  return from.evaluate(
    async (el, { dx, dy, hold }) => {
      const r = el.getBoundingClientRect();
      let x = r.left + r.width / 2;
      let y = r.top + r.height / 2;
      const send = (type: string) =>
        el.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerId: 0,
            pointerType: "touch",
            isPrimary: true,
            button: 0,
            buttons: type === "pointerup" ? 0 : 1,
            clientX: x,
            clientY: y,
          })
        );
      const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
      const sheet = el.closest('[role="dialog"]')!;
      const began = sheet.getBoundingClientRect().top;
      let furthest = 0;
      const look = () => (furthest = Math.max(furthest, Math.abs(sheet.getBoundingClientRect().top - began)));
      send("pointerdown");
      for (let i = 0; i < 8; i++) {
        await wait(16);
        x += dx / 8;
        y += dy / 8;
        send("pointermove");
        look();
      }
      if (hold) await wait(hold);
      look();
      send("pointerup");
      return furthest;
    },
    { dx, dy, hold }
  );
}

test("in a sheet, a tap turns a segment and a switch, and a swipe across a segment moves nothing", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const sheet = await addContribution(page);
  await rests(sheet, "the dialog is not a sheet resting on the bottom edge");

  const how = sheet.getByRole("radiogroup", { name: "How do you contribute?", exact: true });
  const percent = how.getByRole("radio", { name: "Percentage of salary", exact: true });
  const fixed = how.getByRole("radio", { name: "Fixed dollar amount", exact: true });

  await fixed.tap();
  await expect(fixed).toBeChecked();
  expect(await posted(how, "contributionMethod")).toBe("fixed_amount");
  await percent.tap();
  await expect(percent).toBeChecked();
  expect(await posted(how, "contributionMethod")).toBe("percent_of_salary");

  const match = sheet.getByRole("switch", { name: "Employer match", exact: true });
  await match.tap();
  await expect(match).toBeChecked();
  await match.tap();
  await expect(match).not.toBeChecked();
  await atRest(sheet);
  await rests(sheet, "tapping left the sheet off its resting place");

  // A finger sliding across the segments is not a pull on the sheet: it does
  // not move while the finger is down, and is where it was afterwards.
  expect(await drag(fixed, -90, 4), "a sideways swipe on a segment moved the sheet").toBeLessThan(0.5);
  await rests(sheet, "a sideways swipe on a segment left the sheet off its resting place");
  await expect(how.getByRole("radio", { checked: true })).toHaveCount(1);
  await expect(percent).toBeChecked();
});

test("in a sheet, a drag down that starts on a segment leaves the control whole", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const sheet = await addContribution(page);
  await rests(sheet, "the dialog is not a sheet resting on the bottom edge");
  const how = sheet.getByRole("radiogroup", { name: "How do you contribute?", exact: true });
  const percent = how.getByRole("radio", { name: "Percentage of salary", exact: true });
  const fixed = how.getByRole("radio", { name: "Fixed dollar amount", exact: true });

  // A short pull, held and let go: the sheet may follow, and comes back.
  await drag(fixed, 0, 60, 300);
  await expect(sheet).toBeVisible();
  await rests(sheet, "the sheet did not come back to rest");
  // The control is neither half-turned nor stuck: one choice, the form agrees, and a tap still works.
  await expect(how.getByRole("radio", { checked: true })).toHaveCount(1);
  await expect(percent).toBeChecked();
  expect(await posted(how, "contributionMethod")).toBe("percent_of_salary");
  await fixed.tap();
  await expect(fixed).toBeChecked();
  expect(await posted(how, "contributionMethod")).toBe("fixed_amount");

  // A long, fast one may take the sheet away, as a pull anywhere in its body does. Either
  // way nothing is left half done: it is gone, or at rest with one choice.
  await drag(fixed, 0, 500);
  // Read in one look at the page: a sheet on its way out can be gone between
  // two questions about it, and asking the second of nothing never returns.
  const state = () =>
    page.evaluate(() => {
      const sheet = document.querySelector('[role="dialog"]');
      if (!sheet) return "gone";
      const off = Math.round(sheet.getBoundingClientRect().bottom - window.innerHeight);
      const chosen = sheet.querySelectorAll('[role="radiogroup"] [role="radio"][aria-checked="true"]').length;
      const leaving = getComputedStyle(sheet).pointerEvents === "none";
      return leaving ? "leaving" : `open, ${off}px from rest, ${chosen} chosen`;
    });
  await expect.poll(state, "after a long drag the sheet is neither gone nor at rest with one choice").toMatch(/^(gone|open, 0px from rest, 1 chosen)$/);

  // Opened again, it is as a new form is.
  const again = await addContribution(page);
  await atRest(again);
  const fresh = again.getByRole("radiogroup", { name: "How do you contribute?", exact: true });
  await expect(fresh.getByRole("radio", { checked: true })).toHaveText(["Percentage of salary"]);
  await fresh.getByRole("radio", { name: "Fixed dollar amount", exact: true }).tap();
  await expect(fresh.getByRole("radio", { checked: true })).toHaveText(["Fixed dollar amount"]);
});
