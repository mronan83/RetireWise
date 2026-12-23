import { readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { expect, test, type Locator, type Page } from "@playwright/test";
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
 * A page shows only part of what it can do: the rest is in the dialogs, sheets
 * and menus it opens. Each of those is opened here too and read the same way,
 * under its own key ("/settings # Add Contribution"), with every switch turned
 * off and on and every drop-down taken through each of its choices, so a field
 * that appears only for one answer is recorded with the rest. That record was
 * taken while every dialog was still a centred panel, before any became a
 * sheet (#86), and it is required again at a phone's width, where they will.
 *
 * A capability may move or be renamed, which a redesign does, but only by
 * saying so in e2e/capabilities/moved.json, where a reviewer sees each one:
 * "page | kind | old name" -> "page | kind | new name", or a reason it now
 * lives elsewhere. Anything else missing fails the build.
 *
 * Run with UPDATE_CAPABILITIES=1 to add what the app can now do to the
 * baseline. It only ever adds: an entry already recorded stays, whether or
 * not the app still has it, so the record of what existed before the redesign
 * cannot be lost by regenerating it. Taking one out is an edit to the file by
 * hand, in a diff a reviewer reads.
 *
 * What demo mode cannot reach, and so what this does not record:
 *  - the browser's own "Delete ...?" confirmation on a net worth row
 *    (window.confirm; it is not part of the page);
 *  - the assistant's chat panel, which demo mode leaves out;
 *  - the notification bell, its popover and the account menu beside it, which
 *    the header replaces with the Demo badge;
 *  - the notification switches in Settings, which appear only on a device
 *    that has turned notifications on;
 *  - Plaid Link, which is Plaid's own window;
 *  - the drop-downs that say where an uploaded statement goes, which appear
 *    only once a statement has been read.
 */

const BASELINE = join(__dirname, "capabilities", "baseline.json");
const MOVED = join(__dirname, "capabilities", "moved.json");

type Capability = string; // "kind: name"
type Record_ = Record<string, Capability[]>;

/** What one reading finds: the capabilities, and the drop-downs by name, in page order. */
type Reading = { caps: Capability[]; choices: string[] };

/** A drop-down, whichever way it is built: a custom list or the browser's own. */
const CHOICE = 'select, [role="combobox"]';

/**
 * Read what a person can act on inside `scope`: the whole page, or one open
 * dialog, sheet or menu.
 *
 * Inside a popup two things differ, because the pages were recorded first and
 * their names must not move. A field with no label of its own is named by the
 * label beside it, where a page falls back to its placeholder: many dialog
 * fields are labelled only by position, and a placeholder of "6" names
 * nothing. And the hidden inputs a component library keeps to carry a switch's
 * or a drop-down's value to the form are left out: nobody can act on them, and
 * they change when the control is rebuilt.
 */
async function inspect(scope: Locator, popup: boolean): Promise<Reading> {
  return scope.evaluate(
    (root, { popup, CHOICE }) => {
      const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
      // Figures change from run to run; a control is named by its words.
      const words = (s: string) =>
        clean(
          s
            .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, "(an id)")
            .replace(/[-+−]?\$[\d,]+(\.\d+)?|[-+−]?\d[\d,]*(\.\d+)?%?/g, "#")
        );
      // The nearest label that is not some other control's: the last one
      // before the control, however far out (a slider's input sits deep
      // inside it), or one just after it, as beside a switch.
      const beside = (el: Element) => {
        let box: Element | null = el.parentElement;
        for (let i = 0; box && root.contains(box); i++, box = box.parentElement) {
          const labels = [...box.querySelectorAll("label")].filter(
            (l) => l.textContent && (!l.htmlFor || l.htmlFor === el.id)
          );
          const before = labels.filter((l) => l.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
          const label = before[before.length - 1] ?? (i < 3 ? labels[0] : undefined);
          if (label) return label.textContent ?? "";
        }
        return "";
      };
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
        if (popup && el.matches('input, select, textarea, [role="switch"]')) {
          const label = beside(el);
          if (label) return label;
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
      for (const a of root.querySelectorAll("a[href]")) {
        const href = a.getAttribute("href") ?? "";
        if (href.startsWith("#")) continue;
        // An account's own page is one capability whichever account it is,
        // and a link out of a dialog is one whatever it is asked to look up.
        const to = href.replace(/\/accounts\/[0-9a-f-]{36}/, "/accounts/:id");
        out.add(`link: ${popup && /^https?:/.test(to) ? to.replace(/[?#].*$/, "") : to}`);
      }
      for (const el of root.querySelectorAll(
        'button, [role="button"], [role="tab"], [role="switch"], [role="menuitem"], [role="radiogroup"], [role="radio"]'
      )) {
        const name = words(labelOf(el));
        if (name) out.add(`${el.getAttribute("role") ?? "button"}: ${name}`);
      }
      for (const el of root.querySelectorAll("input, select, textarea")) {
        const type = (el as HTMLInputElement).type;
        if (type === "hidden") continue;
        if (popup && el.getAttribute("aria-hidden") === "true") continue;
        const name = words(labelOf(el));
        out.add(`field(${el.tagName === "INPUT" ? type : el.tagName.toLowerCase()}): ${name || "(unlabelled)"}`);
      }
      const choices = [...root.querySelectorAll(CHOICE)].map((el) => words(labelOf(el)));
      return { caps: [...out].sort(), choices };
    },
    { popup, CHOICE }
  );
}

const capabilities = async (page: Page) => (await inspect(page.locator("html"), false)).caps;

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

/** One account's own page stands for every account's. */
async function gotoFirstAccount(page: Page) {
  await page.goto("/accounts", { waitUntil: "networkidle" });
  const first = page.locator('a[href^="/accounts/"]').first();
  if (!(await first.count())) return false;
  await page.goto((await first.getAttribute("href"))!, { waitUntil: "networkidle" });
  return true;
}

async function collect(page: Page, expected: Record_ = {}): Promise<Record_> {
  const all: Record_ = {};
  for (const route of DASHBOARD_ROUTES) {
    await page.goto(route, { waitUntil: "networkidle" });
    all[route] = await read(page, expected[route]);
  }
  if (await gotoFirstAccount(page)) all["/accounts/:id"] = await read(page, expected["/accounts/:id"]);
  return all;
}

/* ───────────────────────── dialogs, sheets and menus ───────────────────────── */

type Popup = {
  /** The page it opens from, as the baseline names it. */
  route: (typeof DASHBOARD_ROUTES)[number] | "/accounts/:id";
  /** Its name in the record. Never read from the page: titles carry account names and tickers. */
  name: string;
  /** A menu's items are read from the menu; everything else is a dialog. */
  role?: "menu";
  /** The heading that shows the right dialog is open. */
  title?: RegExp;
  /** What to press, in order, to open it. */
  open: ((page: Page) => Locator)[];
  /** Buttons inside it that swap one set of fields for another. Never one that saves or deletes. */
  press?: string[];
  /** Drop-downs whose choices are the household's own rows, not something the app offers. */
  data?: string[];
  /** Rows of the household's own data, recorded as one capability, not one per row. */
  rows?: [RegExp, Capability][];
  /** Exists only below desktop width, where a setting is a row that opens a sheet. */
  phoneOnly?: true;
};

const button = (name: string | RegExp) => (page: Page) => page.getByRole("button", { name, exact: true }).first();
const menuItem = (name: string) => (page: Page) => page.getByRole("menuitem", { name, exact: true });
// The pencils and the "..." menu have no name yet, so they are found by their
// icon, as e2e/mobile-overlays.spec.ts finds them.
const icon = (name: string, within = "body") => (page: Page) =>
  page.locator(within).locator(`button:has(svg.lucide-${name})`).first();
const netWorth = (section: string) => `[data-testid="nw-section"][data-section="${section}"]`;
const editRow = (section: string) => (page: Page) =>
  page.locator(netWorth(section)).getByRole("button", { name: "Edit", exact: true }).first();

const POPUPS: Popup[] = [
  {
    route: "/dashboard",
    name: "Export menu",
    role: "menu",
    open: [button("Export")],
  },
  {
    route: "/dashboard",
    name: "Add Goal",
    title: /^Add Goal$/,
    open: [button("Add Goal")],
    press: ["Pay down", "Build toward"],
    rows: [[/^field\(checkbox\): /, "field(checkbox): (an account to link)"]],
  },
  {
    route: "/dashboard",
    name: "Edit Goal",
    title: /^Edit Goal$/,
    open: [icon("pencil", '[data-testid="goals-panel"]')],
  },
  {
    route: "/dashboard",
    name: "Cost basis",
    title: /^Cost basis/,
    open: [button("Edit basis")],
    press: ["Per share", "Total cost"],
  },
  {
    route: "/accounts",
    name: "Add an Account",
    title: /^Add an Account$/,
    open: [button("Add Account")],
  },
  {
    route: "/accounts",
    name: "Add Account Manually",
    title: /^Add Account Manually$/,
    open: [button("Add Account"), button(/^Add manually/)],
  },
  {
    route: "/holdings",
    name: "Add Holding",
    title: /^Add Holding$/,
    open: [button("Add Holding")],
    data: ["Account"],
  },
  {
    route: "/holdings",
    name: "Cost basis",
    title: /^Cost basis/,
    open: [button("Edit basis")],
    press: ["Per share", "Total cost"],
  },
  {
    route: "/accounts/:id",
    name: "Account menu",
    role: "menu",
    open: [icon("ellipsis")],
  },
  {
    route: "/accounts/:id",
    name: "Edit Account",
    title: /^Edit Account$/,
    open: [icon("ellipsis"), menuItem("Edit Account")],
  },
  {
    // Opened and read; the Delete inside it is never pressed.
    route: "/accounts/:id",
    name: "Delete Account",
    title: /^Delete Account$/,
    open: [icon("ellipsis"), menuItem("Delete Account")],
  },
  {
    // "Add Contribution" on an account with none, "Add another" on one with some.
    route: "/accounts/:id",
    name: "Add Contribution",
    title: /^Add Contribution for /,
    open: [button(/^(Add Contribution|Add another)$/)],
  },
  {
    route: "/accounts/:id",
    name: "Add Holding",
    title: /^Add Holding$/,
    open: [button("Add Holding")],
    data: ["Account"],
  },
  {
    route: "/accounts/:id",
    name: "Cost basis",
    title: /^Cost basis/,
    open: [button("Edit basis")],
    press: ["Per share", "Total cost"],
  },
  {
    route: "/settings",
    name: "Add Contribution",
    title: /^Add Contribution$/,
    open: [button("Add Contribution")],
    data: ["Which account?"],
  },
  {
    route: "/settings",
    name: "Edit Contribution",
    title: /^Edit Contribution$/,
    open: [icon("pencil")],
    data: ["Account"],
  },
  { route: "/net-worth", name: "Add Property", title: /^Add Property$/, open: [button("Add Property")] },
  { route: "/net-worth", name: "Edit Property", title: /^Edit Property$/, open: [editRow("real_estate")] },
  { route: "/net-worth", name: "Add Cash Account", title: /^Add Cash Account$/, open: [button("Add Cash Account")] },
  { route: "/net-worth", name: "Edit Cash Account", title: /^Edit Cash Account$/, open: [editRow("cash")] },
  { route: "/net-worth", name: "Add Vehicle", title: /^Add Vehicle$/, open: [button("Add Vehicle")] },
  { route: "/net-worth", name: "Edit Vehicle", title: /^Edit Vehicle$/, open: [editRow("vehicle")] },
  {
    route: "/net-worth",
    name: "Add Debt",
    title: /^Add Debt$/,
    open: [button("Add Debt")],
    data: ["Secured against (optional)"],
  },
  {
    route: "/net-worth",
    name: "Edit Debt",
    title: /^Edit Debt$/,
    open: [editRow("debt")],
    data: ["Secured against (optional)"],
  },
  { route: "/projections", name: "Market scenario", title: /^Market scenario$/, open: [button(/^Market scenario/)], phoneOnly: true },
  { route: "/projections", name: "Social Security", title: /^Social Security$/, open: [button(/^Social Security/)], phoneOnly: true },
  { route: "/projections", name: "Withdrawal method", title: /^Withdrawal method$/, open: [button(/^Withdrawal method/)], phoneOnly: true },
  { route: "/projections", name: "Spending & rate", title: /^Spending & rate$/, open: [button(/^Spending & rate/)], phoneOnly: true },
];

const keyOf = (popup: Popup) => `${popup.route} # ${popup.name}`;
/** A popup's entries are under "<page> # <name>"; a page's under "<page>". */
const isPopupKey = (key: string) => key.includes(" # ");
const PHONE_ONLY = new Set(POPUPS.filter((p) => p.phoneOnly).map(keyOf));

/** Let what a press changed reach the page before it is read. */
const settle = (page: Page) =>
  page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

/** Anything a popup can leave open over the page. */
const overlays = (page: Page) => page.locator('[role="dialog"], [role="menu"], [role="listbox"]');

/**
 * Open a popup and return it. The page is loaded afresh unless the last popup
 * came from the same page and closed cleanly, which leaves the page as it was:
 * demo mode saves nothing, and nothing here presses a button that would.
 */
async function openPopup(page: Page, popup: Popup, last?: Popup): Promise<Locator> {
  let ready = false;
  if (last?.route === popup.route) {
    for (let i = 0; i < 3 && (await overlays(page).count()) > 0; i++) {
      await page.keyboard.press("Escape");
      await settle(page);
    }
    ready = await overlays(page)
      .first()
      .waitFor({ state: "detached", timeout: 3_000 })
      .then(() => true, () => false);
  }
  if (!ready) {
    if (popup.route === "/accounts/:id") {
      expect(await gotoFirstAccount(page), "no account to open: is the demo household seeded?").toBe(true);
    } else {
      await page.goto(popup.route, { waitUntil: "networkidle" });
    }
  }
  const box = page.getByRole(popup.role ?? "dialog");
  const opened = popup.title ? box.getByRole("heading", { name: popup.title }) : box;
  for (const [i, step] of popup.open.entries()) {
    const next = i + 1 < popup.open.length ? popup.open[i + 1](page) : opened;
    // A button can be on the page before it answers, so press until it does.
    await expect(async () => {
      if (!(await next.isVisible())) await step(page).click({ timeout: 3_000 });
      await expect(next).toBeVisible({ timeout: 3_000 });
    }, `${keyOf(popup)}: could not be opened`).toPass({ timeout: 30_000 });
  }
  await expect(box).toHaveCount(1);
  return box;
}

/**
 * Turn every switch in the popup one way. Asked through Playwright, which
 * reads a native checkbox and an ARIA switch alike, so this does not depend
 * on how a switch is built. A switch can reveal another, hence the loop.
 */
async function setSwitches(page: Page, box: Locator, on: boolean) {
  for (let pass = 0; pass < 4; pass++) {
    const switches = box.getByRole("switch");
    const n = await switches.count();
    for (let i = 0; i < n; i++) await switches.nth(i).setChecked(on);
    await settle(page);
    if ((await box.getByRole("switch").count()) === n) return;
  }
}

/**
 * The choices a drop-down offers, and how to pick the nth of them. `control`
 * finds it afresh each time, because picking can redraw the form around it.
 */
async function optionsOf(page: Page, control: () => Promise<Locator>) {
  if ((await (await control()).evaluate((el) => el.tagName)) === "SELECT") {
    const names = await (await control()).locator("option").allInnerTexts();
    return { names, pick: async (i: number) => void (await (await control()).selectOption({ index: i })) };
  }
  const list = page.getByRole("listbox");
  const show = async () => {
    await expect(async () => {
      if (!(await list.isVisible())) await (await control()).click({ timeout: 3_000 });
      await expect(list).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 15_000 });
  };
  await show();
  const names = await list.getByRole("option").allInnerTexts();
  return {
    names,
    pick: async (i: number) => {
      await show();
      await list.getByRole("option").nth(i).click();
      await expect(list).toHaveCount(0);
    },
  };
}

/**
 * Everything a popup can show. It is read as it opens, with every switch off,
 * with every switch on, and then again for each choice of each drop-down, and
 * after each button that swaps its fields: what is recorded is all of it.
 */
async function explore(page: Page, popup: Popup, box: Locator): Promise<Capability[]> {
  const found = new Set<Capability>();
  const clean = (s: string) => s.replace(/\s+/g, " ").trim();
  const note = async () => {
    const reading = await inspect(box, true);
    for (const cap of reading.caps) found.add(cap);
    return reading;
  };
  // A drop-down is known by its name and which of that name it is.
  const idsOf = (choices: string[]) =>
    choices.map((name, i) => `${name} [${choices.slice(0, i).filter((c) => c === name).length}]`);

  await note();
  await setSwitches(page, box, false);
  await note();

  const done = new Set<string>();
  const sweep = async () => {
    await setSwitches(page, box, true);
    for (;;) {
      const { choices } = await note();
      const ids = idsOf(choices);
      const first = ids.findIndex((id) => !done.has(id));
      if (first < 0) return;
      const id = ids[first];
      const name = choices[first];
      done.add(id);
      const control = async () => {
        const at = idsOf((await inspect(box, true)).choices).indexOf(id);
        expect(at, `${keyOf(popup)}: the "${name}" drop-down went away while it was being read`).toBeGreaterThanOrEqual(0);
        return box.locator(CHOICE).nth(at);
      };
      const { names, pick } = await optionsOf(page, control);
      expect(names.length, `${keyOf(popup)}: the "${name}" drop-down offers nothing`).toBeGreaterThan(0);
      for (const [i, option] of names.entries()) {
        if (!popup.data?.includes(name)) found.add(`option(${name}): ${clean(option)}`);
        await pick(i);
        await settle(page);
        // A choice can reveal fields, switches and other drop-downs.
        await sweep();
      }
    }
  };
  await sweep();

  for (const name of popup.press ?? []) {
    await box.getByRole("button", { name, exact: true }).click();
    await settle(page);
    await sweep();
  }

  const rows = popup.rows ?? [];
  return [...new Set([...found].map((cap) => rows.find(([row]) => row.test(cap))?.[1] ?? cap))].sort();
}

async function collectPopups(page: Page, which: Popup[]): Promise<Record_> {
  const all: Record_ = {};
  for (const [i, popup] of which.entries()) {
    const box = await openPopup(page, popup, which[i - 1]);
    all[keyOf(popup)] = await explore(page, popup, box);
    expect(all[keyOf(popup)].length, `${keyOf(popup)}: opened, but nothing in it could be read`).toBeGreaterThan(0);
  }
  return all;
}

/* ───────────────────────────────── the checks ───────────────────────────────── */

const readBaseline = () => JSON.parse(readFileSync(BASELINE, "utf8")) as Record_;
const readMoved = () => JSON.parse(readFileSync(MOVED, "utf8")) as Record<string, string>;
/** Add what is there now to the record. Nothing already recorded is taken out or moved. */
function addToBaseline(now: Record_) {
  const record = readBaseline();
  const keys = [...Object.keys(record), ...Object.keys(now).filter((key) => !(key in record))];
  const next = Object.fromEntries(
    keys.map((key) => [key, [...new Set([...(record[key] ?? []), ...(now[key] ?? [])])].sort()])
  );
  writeFileSync(BASELINE, JSON.stringify(next, null, 2) + "\n");
}

/** Everything in `baseline` that is neither in `now` nor recorded as moved. */
function missingFrom(baseline: Record_, now: Record_, moved: Record<string, string>): string[] {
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
  return missing;
}

const only = (record: Record_, keep: (key: string) => boolean): Record_ =>
  Object.fromEntries(Object.entries(record).filter(([key]) => keep(key)));

test.describe("capability parity", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "measured once, in Chromium");

  test.describe("at a desktop width", () => {
    // Where the full navigation is on screen; the phone layouts are covered
    // by the layout suites, and the dialogs again below.
    test.use({ viewport: { width: 1280, height: 900 } });

    test("every page keeps everything a person could do before the redesign", async ({ page }) => {
      test.setTimeout(420_000);
      await enterDemoMode(page);
      const here = POPUPS.filter((p) => !p.phoneOnly);

      if (process.env.UPDATE_CAPABILITIES === "1") {
        addToBaseline({ ...(await collect(page)), ...(await collectPopups(page, here)) });
        return;
      }

      const baseline = only(readBaseline(), (key) => !PHONE_ONLY.has(key));
      const moved = readMoved();
      // What was moved away on purpose is not worth waiting for.
      const stays = Object.fromEntries(
        Object.entries(baseline).map(([route, caps]) => [route, caps.filter((c) => !moved[`${route} | ${c}`])])
      );
      const now = { ...(await collect(page, stays)), ...(await collectPopups(page, here)) };
      const missing = missingFrom(baseline, now, moved);
      expect(
        missing,
        `These capabilities existed before the redesign and are gone. Restore them, or record where each moved in e2e/capabilities/moved.json:\n${missing.join("\n")}`
      ).toEqual([]);
    });
  });

  test.describe("at a phone's width", () => {
    // The pages are measured once, above. The dialogs are measured twice,
    // because this is the width at which a dialog becomes a sheet (#86), and
    // a sheet must hold every field and action the dialog held.
    test.use({ viewport: { width: 390, height: 844 } });

    test("every dialog, sheet and menu keeps every field and action", async ({ page }) => {
      test.setTimeout(420_000);
      await enterDemoMode(page);
      const now = await collectPopups(page, POPUPS);

      if (process.env.UPDATE_CAPABILITIES === "1") {
        // Only the sheets that exist at this width alone are recorded from
        // here. The rest were recorded at desktop width and must be met.
        addToBaseline(only(now, (key) => PHONE_ONLY.has(key)));
      }

      const missing = missingFrom(only(readBaseline(), isPopupKey), now, readMoved());
      expect(
        missing,
        `These fields and actions were recorded in a dialog, sheet or menu and are not in it at a phone's width. Restore them, or record where each moved in e2e/capabilities/moved.json:\n${missing.join("\n")}`
      ).toEqual([]);
    });
  });
});
