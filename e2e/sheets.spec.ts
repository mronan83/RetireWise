import { expect, test, type Locator, type Page } from "@playwright/test";
import { atRest, enterDemoMode } from "./helpers";

/**
 * On a phone a dialog is a sheet from the bottom edge that follows the finger
 * (ADR-038): pulled down far enough or flicked it goes away, pulled a little
 * it comes back, and it can be caught while it is still moving. A desktop
 * keeps its centred dialog. What the sheet holds is checked by
 * e2e/capability-parity.spec.ts; the arithmetic by scripts/test-spring.ts.
 */

const DIALOG = '[data-slot="dialog-content"]';
const SHEET = '[data-slot="sheet-content"]';
const GRABBER = '[data-slot="sheet-grabber"]';
const PAGE = '[data-slot="app-page"]';

/** How far below its resting place a sheet is drawn; negative is above. */
const offset = (panel: Locator) =>
  panel.evaluate((el) => Math.round(el.getBoundingClientRect().bottom - window.innerHeight));

const scaleOf = (page: Page) =>
  page.locator(PAGE).evaluate((el) => {
    const t = getComputedStyle(el).transform;
    return t === "none" ? 1 : new DOMMatrixReadOnly(t).a;
  });

/**
 * A finger, as Pointer Events sent to the page: Playwright's WebKit will not
 * build a Touch, and the sheet listens for pointers. Moves are spaced in real
 * time, because how fast the finger was going decides what letting go does.
 */
type Finger = {
  /** Touch the middle of what `selector` finds. */
  down: (selector: string) => void;
  /** Move `dy` pixels down the screen (up, if negative) in `steps` moves, `pace` ms apart. */
  move: (dy: number, steps: number, pace: number) => Promise<void>;
  /** Lift, after holding still for `pause` ms: a finger that stops first puts the sheet down where it is. */
  up: (pause: number) => Promise<void>;
};
async function installFinger(page: Page) {
  await page.addInitScript(() => {
    let held: { el: Element; x: number; y: number } | null = null;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const send = (type: string) =>
      held!.el.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 7,
          pointerType: "touch",
          isPrimary: true,
          button: 0,
          clientX: held!.x,
          clientY: held!.y,
        })
      );
    (window as unknown as { finger: unknown }).finger = {
      down(selector: string) {
        const el = document.querySelector(selector)!;
        const r = el.getBoundingClientRect();
        held = { el, x: r.left + r.width / 2, y: r.top + r.height / 2 };
        send("pointerdown");
      },
      async move(dy: number, steps: number, pace: number) {
        for (let i = 0; i < steps; i++) {
          await wait(pace);
          held!.y += dy / steps;
          send("pointermove");
        }
      },
      async up(pause: number) {
        if (pause) await wait(pause);
        send("pointerup");
        held = null;
      },
    };
  });
}

const finger = (page: Page) => ({
  down: (selector: string) =>
    page.evaluate((selector) => (window as unknown as { finger: Finger }).finger.down(selector), selector),
  move: (dy: number, steps = 8, pace = 16) =>
    page.evaluate(([dy, steps, pace]) => (window as unknown as { finger: Finger }).finger.move(dy, steps, pace), [dy, steps, pace]),
  up: (pause = 0) => page.evaluate((pause) => (window as unknown as { finger: Finger }).finger.up(pause), pause),
});

async function openAddAccount(page: Page) {
  await page.goto("/accounts", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /add account/i }).first().click();
  const sheet = page.locator(DIALOG);
  await expect(sheet).toBeVisible();
  await atRest(sheet);
  return sheet;
}

test.beforeEach(async ({ page }) => {
  await installFinger(page);
  await enterDemoMode(page);
});

test("a dialog opens as a sheet on the bottom edge, with everything in it, and the page stands back", async ({ page }) => {
  const sheet = await openAddAccount(page);
  const view = page.viewportSize()!;
  const box = (await sheet.boundingBox())!;
  expect(Math.round(box.x), "the sheet stops short of the left edge").toBe(0);
  expect(Math.round(box.width), "the sheet is not as wide as the screen").toBe(view.width);
  expect(Math.round(box.y + box.height), "the sheet is not on the bottom edge").toBe(view.height);
  expect(box.y, "the sheet starts above the screen").toBeGreaterThanOrEqual(0);
  await expect(sheet).toHaveAttribute("role", "dialog");

  await expect(sheet.locator(GRABBER)).toBeVisible();
  await expect(sheet.getByRole("heading", { name: "Add an Account" })).toBeInViewport();
  await expect(sheet.getByRole("button", { name: "Close" })).toBeInViewport();
  await expect(sheet.getByRole("button", { name: /Connect Account/ })).toBeInViewport();

  expect(await scaleOf(page), "the page behind did not stand back").toBeLessThan(0.97);
  // The tab bar is not part of what scales: it stays on its edge.
  const bar = (await page.locator('[data-slot="tab-bar"]').boundingBox())!;
  expect(Math.round(bar.y + bar.height)).toBe(view.height);

  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => scaleOf(page), "the page did not come back").toBe(1);
});

test("the sheet follows the finger, and a short pull springs back", async ({ page }) => {
  const sheet = await openAddAccount(page);
  const touch = finger(page);
  await touch.down(GRABBER);
  await touch.move(60);
  const pulled = await offset(sheet);
  expect(pulled, "the sheet did not follow the finger").toBeGreaterThan(40);
  expect(pulled).toBeLessThanOrEqual(60);
  await touch.up(150);
  await expect.poll(() => offset(sheet), "the sheet did not come back").toBe(0);
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("button", { name: /Connect Account/ })).toBeInViewport();
});

test("a slow pull past the threshold dismisses", async ({ page }) => {
  const sheet = await openAddAccount(page);
  const height = (await sheet.boundingBox())!.height;
  const touch = finger(page);
  await touch.down(GRABBER);
  await touch.move(height * 0.55, 12);
  // Held still before letting go, so only how far it was pulled counts.
  await touch.up(150);
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => scaleOf(page)).toBe(1);
});

test("a quick flick dismisses from well short of the threshold", async ({ page }) => {
  const sheet = await openAddAccount(page);
  const height = (await sheet.boundingBox())!.height;
  const touch = finger(page);
  await touch.down(GRABBER);
  await touch.move(height * 0.2, 3);
  await touch.up();
  await expect(sheet).toHaveCount(0);
});

test("pulled up past rest the sheet resists, and comes back", async ({ page }) => {
  const sheet = await openAddAccount(page);
  const touch = finger(page);
  await touch.down(GRABBER);
  await touch.move(-120);
  const lifted = await offset(sheet);
  expect(lifted, "the sheet did not move up at all").toBeLessThan(0);
  expect(lifted, "the sheet followed the finger up without resisting").toBeGreaterThan(-100);
  await touch.up(150);
  await expect.poll(() => offset(sheet)).toBe(0);
  await expect(sheet).toBeVisible();
});

test("a touch in a scrolled body scrolls, and from the top of the body it pulls", async ({ page }) => {
  const sheet = await openAddAccount(page);
  // Longer than any screen, then scrolled part of the way down.
  await sheet.evaluate((el) => {
    const filler = document.createElement("div");
    filler.style.height = "3000px";
    el.appendChild(filler);
    el.scrollTop = 40;
  });
  const height = (await sheet.boundingBox())!.height;
  // The line under the title: part of the body, and still on screen.
  const body = `${DIALOG} > p`;
  const touch = finger(page);
  await touch.down(body);
  await touch.move(height * 0.55, 12);
  expect(await offset(sheet), "a scroll moved the sheet").toBe(0);
  await touch.up(150);
  await expect(sheet).toBeVisible();
  expect(await sheet.evaluate((el) => el.scrollTop), "the sheet lost its place").toBe(40);

  await sheet.evaluate((el) => (el.scrollTop = 0));
  await touch.down(body);
  // Upward first is a scroll too, however far down it goes afterwards.
  await touch.move(-30, 3);
  await touch.move(height * 0.55, 12);
  expect(await offset(sheet), "an upward touch pulled the sheet").toBe(0);
  await touch.up(150);
  await expect(sheet).toBeVisible();

  await touch.down(body);
  await touch.move(height * 0.55, 12);
  await touch.up(150);
  await expect(sheet).toHaveCount(0);
});

/**
 * The same with a real touch, which only Chromium can be sent. The tests
 * above send pointers, and a pointer never makes the browser scroll; a touch
 * does, and the browser then takes the gesture away unless the sheet claimed
 * it first. So this is what proves a pull from the body survives, and that a
 * scroll is left to the browser.
 */
test("a real touch pulls the sheet from the top of its body, and scrolls it otherwise", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium can be sent a real touch");
  const sheet = await openAddAccount(page);
  await sheet.evaluate((el) => {
    const filler = document.createElement("div");
    filler.style.height = "3000px";
    el.appendChild(filler);
  });
  const box = (await sheet.boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const x = box.x + box.width / 2;
  const touch = async (type: "touchStart" | "touchMove" | "touchEnd", y?: number) => {
    await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y === undefined ? [] : [{ x, y }] });
  };
  const drag = async (from: number, by: number, steps = 12) => {
    await touch("touchStart", from);
    for (let i = 1; i <= steps; i++) {
      await page.waitForTimeout(16);
      await touch("touchMove", from + (by * i) / steps);
    }
  };

  // Up from the middle of the body: the content scrolls and the sheet stays.
  await drag(box.y + box.height / 2, -200);
  await touch("touchEnd");
  await expect.poll(() => sheet.evaluate((el) => el.scrollTop), "the body did not scroll").toBeGreaterThan(100);
  expect(await offset(sheet), "scrolling moved the sheet").toBe(0);

  // Down again while scrolled: it scrolls back, and still does not pull.
  const before = await sheet.evaluate((el) => el.scrollTop);
  await drag(box.y + box.height / 2, 80);
  await touch("touchEnd");
  await expect.poll(() => sheet.evaluate((el) => el.scrollTop)).toBeLessThan(before);
  expect(await offset(sheet)).toBe(0);
  await expect(sheet).toBeVisible();

  // From the top of the body, down: the sheet comes with the finger and goes.
  await sheet.evaluate((el) => (el.scrollTop = 0));
  await drag(box.y + 120, box.height * 0.55);
  expect(await offset(sheet), "the browser took the touch from the sheet").toBeGreaterThan(box.height * 0.4);
  await page.waitForTimeout(150);
  await touch("touchEnd");
  await expect(sheet).toHaveCount(0);
});

test("a sheet caught while it is still rising stays with the finger", async ({ page }) => {
  await page.goto("/accounts", { waitUntil: "networkidle" });
  // Opened and caught in the page, on the same frame, so nothing can settle in between.
  const caught = await page.evaluate(async (selector) => {
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    const below = (el: Element) => el.getBoundingClientRect().bottom - window.innerHeight;
    [...document.querySelectorAll("button")].find((b) => /add account/i.test(b.textContent ?? ""))!.click();
    let el: Element | null = null;
    for (let i = 0; i < 120 && !el; i++) {
      await frame();
      const found = document.querySelector(selector);
      if (found && below(found) > 0 && below(found) < found.getBoundingClientRect().height * 0.8) el = found;
    }
    if (!el) return null;
    (window as unknown as { finger: Finger }).finger.down(`${selector} [data-slot="sheet-grabber"]`);
    const when = below(el);
    for (let i = 0; i < 6; i++) await frame();
    return { when, later: below(el) };
  }, DIALOG);
  expect(caught, "the sheet was never seen on its way up").not.toBeNull();
  expect(caught!.when, "the sheet was already at rest").toBeGreaterThan(1);
  expect(Math.abs(caught!.later - caught!.when), "the sheet kept moving after it was caught").toBeLessThan(1);

  // Let go without moving and it carries on to where it was going.
  const sheet = page.locator(DIALOG);
  await finger(page).up();
  await expect.poll(() => offset(sheet)).toBe(0);
  await expect(sheet).toBeVisible();
});

test("Escape and the close button still close it, and focus goes back", async ({ page }) => {
  await page.goto("/accounts", { waitUntil: "networkidle" });
  // Opened from the keyboard, so every browser agrees on where focus was.
  const add = page.getByRole("button", { name: /add account/i }).first();
  const sheet = page.locator(DIALOG);
  await add.focus();
  await page.keyboard.press("Enter");
  await expect(sheet).toBeVisible();
  await atRest(sheet);
  expect(await sheet.evaluate((el) => el.contains(document.activeElement)), "focus is not inside the sheet").toBe(true);
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(add).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(sheet).toBeVisible();
  await atRest(sheet);
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(add).toBeFocused();
});

test("a projection setting's sheet pulls away the same way", async ({ page }) => {
  await page.goto("/projections", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^Market scenario/ }).click();
  const sheet = page.locator(SHEET);
  await expect(sheet).toBeVisible();
  await atRest(sheet);
  expect(await offset(sheet)).toBe(0);
  await expect(sheet.locator(GRABBER)).toBeVisible();
  await expect(sheet.getByRole("button", { name: /^Conservative/ })).toBeInViewport();

  const touch = finger(page);
  await touch.down(`${SHEET} ${GRABBER}`);
  await touch.move(40);
  await touch.up(150);
  await expect.poll(() => offset(sheet)).toBe(0);

  await touch.down(`${SHEET} [data-slot="sheet-title"]`);
  await touch.move((await sheet.boundingBox())!.height * 0.2, 3);
  await touch.up();
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => scaleOf(page)).toBe(1);
});

test("going back with a sheet open leaves nothing open and the page at full size", async ({ page }) => {
  await page.goto("/more", { waitUntil: "networkidle" });
  await page.locator('main ul a[href="/settings"]').click();
  await page.waitForURL("**/settings");
  await page.getByRole("button", { name: /add contribution/i }).first().click();
  const sheet = page.locator(DIALOG);
  await atRest(sheet);
  expect(await scaleOf(page)).toBeLessThan(0.97);
  await page.goBack();
  await page.waitForURL("**/more");
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => scaleOf(page)).toBe(1);
  await expect(page.locator(PAGE)).toHaveCSS("clip-path", "none");
});

test("a desktop keeps its centred dialog", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const dialog = await openAddAccount(page);
  const box = (await dialog.boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - 1280 / 2), "the dialog is not centred across").toBeLessThanOrEqual(1);
  expect(Math.abs(box.y + box.height / 2 - 900 / 2), "the dialog is not centred down").toBeLessThanOrEqual(1);
  expect(box.width).toBeLessThan(600);
  await expect(dialog.locator(GRABBER)).toHaveCount(0);
  await expect(dialog).not.toHaveAttribute("data-sheet");
  expect(await scaleOf(page), "a desktop's page stood back").toBe(1);

  // And it does not follow a pointer.
  const touch = finger(page);
  await touch.down(`${DIALOG} [data-slot="dialog-title"]`);
  await touch.move(200);
  await touch.up(150);
  await expect(dialog).toBeVisible();
  expect(Math.round((await dialog.boundingBox())!.y)).toBe(Math.round(box.y));
});

test("with Reduce Motion on it opens and closes without the slide, and the page stays put", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/accounts", { waitUntil: "networkidle" });
  // Every frame the sheet is in the page, how far below its resting place it is drawn.
  await page.evaluate((selector) => {
    const seen: number[] = [];
    (window as unknown as { seen: number[] }).seen = seen;
    const watch = () => {
      const el = document.querySelector(selector);
      if (el) seen.push(Math.round(el.getBoundingClientRect().bottom - window.innerHeight));
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  }, DIALOG);

  const add = page.getByRole("button", { name: /add account/i }).first();
  await add.click();
  const sheet = page.locator(DIALOG);
  await expect(sheet).toBeVisible();
  await atRest(sheet);
  expect(await offset(sheet)).toBe(0);
  expect(await scaleOf(page), "the page behind moved").toBe(1);
  const height = (await sheet.boundingBox())!.height;

  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await add.click();
  await expect(sheet).toBeVisible();
  await atRest(sheet);

  // Open twice and closed once, and never drawn anywhere between away and at rest.
  const between = await page.evaluate(
    (height) => (window as unknown as { seen: number[] }).seen.filter((y) => y > 1 && y < height - 1),
    height
  );
  expect(between, "the sheet slid").toEqual([]);

  // A pull still dismisses; it just does not fly.
  const touch = finger(page);
  await touch.down(GRABBER);
  await touch.move(height * 0.55, 12);
  await touch.up(150);
  await expect(sheet).toHaveCount(0);
});
