import { expect, test, type Page } from "@playwright/test";
import { enterDemoMode } from "./helpers";

/**
 * Chart text can be read in both themes (#90).
 *
 * The charts wrote their colours as hsl(var(--…)) around variables that hold
 * whole oklch() colours. A browser throws such a value away without a word,
 * so axis labels fell back to black, on the near-black cards of the default
 * theme. Nothing in the code looks wrong when that happens, so this measures
 * the colour that reached the screen: 4.5:1 is WCAG AA for small text.
 *
 * The net worth charts need history the demo household does not have. The
 * lint rule on hsl(var(…)) in eslint.config.mjs covers them, and every file.
 */

async function unreadable(page: Page) {
  return page.evaluate(() => {
    const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", {
      willReadFrequently: true,
    })!;
    // Painting is the one way to turn any CSS colour, oklch() included, into RGB.
    const paint = (colours: string[]) => {
      ctx.clearRect(0, 0, 1, 1);
      for (const c of colours) {
        ctx.fillStyle = c;
        ctx.fillRect(0, 0, 1, 1);
      }
      return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const light = (rgb: number[]) => {
      const [r, g, b] = rgb.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const behind = (el: Element) => {
      const layers: string[] = [];
      for (let a: Element | null = el; a; a = a.parentElement) layers.unshift(getComputedStyle(a).backgroundColor);
      return layers;
    };
    const texts = [...document.querySelectorAll(".recharts-surface text")].filter((t) => t.textContent?.trim());
    const bad = texts.flatMap((t) => {
      const under = behind(t.closest("svg")!);
      const [a, b] = [light(paint(under)), light(paint([...under, getComputedStyle(t).fill]))].sort((x, y) => y - x);
      const ratio = (a + 0.05) / (b + 0.05);
      return ratio < 4.5 ? [`"${t.textContent}" ${ratio.toFixed(1)}:1`] : [];
    });
    return { count: texts.length, bad };
  });
}

async function expectReadable(page: Page, where: string) {
  await expect(page.locator(".recharts-surface text").first(), `${where}: no chart text`).toBeVisible();
  const { count, bad } = await unreadable(page);
  expect(count).toBeGreaterThan(0);
  expect(bad, `${where}: chart text too faint to read`).toEqual([]);
}

for (const theme of ["dark", "light"]) {
  test(`chart text is readable in ${theme} mode`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript((t) => {
      try {
        localStorage.setItem("theme", t);
      } catch {}
    }, theme);
    await enterDemoMode(page);
    await expect(page.locator("html")).toHaveClass(new RegExp(`\\b${theme}\\b`));

    for (const route of ["/dashboard", "/projections"]) {
      await page.goto(route);
      await expectReadable(page, route);
    }

    await page.goto("/analytics");
    let charts = 0;
    await expect(page.getByRole("tab").first()).toBeVisible();
    for (const tab of await page.getByRole("tab").all()) {
      await tab.click();
      await expect(tab).toHaveAttribute("aria-selected", "true");
      await page.waitForTimeout(300);
      if ((await page.locator(".recharts-surface text:visible").count()) === 0) continue;
      charts++;
      await expectReadable(page, `/analytics, ${await tab.innerText()}`);
    }
    expect(charts, "no chart found on any Analytics tab").toBeGreaterThan(1);
  });
}
