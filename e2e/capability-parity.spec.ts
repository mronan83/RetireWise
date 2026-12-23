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
 * A page shows only part of what it can do. So each page is also worked: its
 * closed disclosures are opened, every switch is turned off and on, and every
 * drop-down and segmented control is taken through each of its choices, and
 * what can be seen at each step is recorded with the rest, the choices
 * themselves included. The dialogs, sheets and menus a page opens are opened
 * and worked the same way, each under its own key ("/settings # Add
 * Contribution"), with their empty fields filled in, since a button can wait
 * for an address. That record was taken while every dialog was still a
 * centred panel, before any became a sheet (#86), and it is required again at
 * a phone's width, where they will.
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
 * What is not in the record.
 *
 * Demo mode, which this runs in, cannot reach:
 *  - the assistant's chat panel, the notification bell with its popover, and
 *    the account menu beside it: the layout and header leave all three out in
 *    demo mode;
 *  - the notification switches in Settings, which appear only in a browser
 *    that has granted permission and subscribed, with the push keys set;
 *  - Plaid Link, which is Plaid's own window;
 *  - "Clear" in the cost basis dialog, offered only for a basis typed by hand:
 *    the seeded household has none, and demo mode refuses the write that
 *    would make one;
 *  - "Disconnect from institution" in an account's menu, offered only for an
 *    account linked through Plaid: the seeded household has none.
 *
 * The record does not go:
 *  - into the browser's own "Delete ...?" confirmation on a net worth row
 *    (window.confirm is not part of the page);
 *  - behind any tab but the one a page opens on, or into a help tip;
 *  - past a button that acts: nothing is saved, imported, decoded, deleted or
 *    sent, so what a page shows only after one of those is not read;
 *  - into the fields of a page, as opposed to a dialog: they are not typed in;
 *  - to a phone's width for the pages themselves, which the layout suites
 *    cover; only dialogs, sheets and menus are read at both widths;
 *  - through every combination of choices: each drop-down is taken through
 *    its choices with the others where they were left.
 *
 * Every entry counts only where a person can reach it (see `inspect`), on
 * pages and in popups alike, whenever it was recorded. The exceptions are
 * the page entries listed one by one in e2e/capabilities/unseen.json, each
 * with its reason: they were in the page but never reachable at desktop
 * width (the hidden input behind a switch or a drop-down, the tab bar's More
 * link), and they are still required to be in the page. Recording never adds
 * to that list.
 *
 * What "reach" does not catch: a control faded to nothing that still takes
 * presses; one covered by a pseudo-element of what holds it, or covered
 * anywhere but its middle; one too small to aim at (under 8px), which is not
 * tested for cover; one pushed out sideways inside a box that scrolls
 * sideways and not down, which is taken for a wide table; and an empty
 * dialog field pushed out sideways, because empty fields are typed into and
 * typing scrolls the dialog to it. Two err the other way, towards reporting
 * a loss: a control in a box that scrolls both down and sideways (a tall,
 * wide table) is read as out of reach, and a sideways row a pixel taller
 * than its box can be misread the same way. A popup is waited on for at most
 * two seconds before it is read. A choice whose name holds a figure the code
 * owns is recorded with that figure. A drop-down whose list depends on
 * another's is read again only when it shows a choice not seen in it before.
 */

const BASELINE = join(__dirname, "capabilities", "baseline.json");
const MOVED = join(__dirname, "capabilities", "moved.json");
const UNSEEN = join(__dirname, "capabilities", "unseen.json");

type Capability = string; // "kind: name"
type Record_ = Record<string, Capability[]>;

/**
 * A control that offers a set of choices, however it is built: a custom list,
 * the browser's own select, or a segmented control (a radio group).
 */
type Choice = {
  name: string;
  /** Its place among everything CHOICE matches in the scope. */
  at: number;
  /** What it shows as chosen, where that can be read without opening it. */
  shows: string;
  /** Its choices, where they are in the page without opening it, and each one's place among its options or radios. */
  options?: string[];
  optionAt?: number[];
};
type Reading = { caps: Capability[]; choices: Choice[] };

const CHOICE = 'select, [role="combobox"], [role="radiogroup"]';
// A component library's radio is an element with the role, followed by a
// hidden input that carries its value to the form. The input is not a choice.
const RADIO = '[role="radio"], input[type="radio"]:not([aria-hidden="true"])';

/** Choice controls whose choices are the household's own rows, not something the app offers. */
const OWN_ROWS = [
  "Account",
  "Which account?",
  "Secured against (optional)",
  "Account to import into",
  "Target Account",
  "Apply to",
];

/** No single press, pick or fill may take longer than this; a stuck control fails here, by name. */
const ACT = 8_000;

type How = {
  /** Name controls as the baseline first did, so the entries taken then can still be found. */
  old?: boolean;
  /** Count everything in the page, reachable or not. Only for the entries listed in unseen.json. */
  all?: boolean;
  /** How many levels out to look for a label beside an unlabelled field. */
  far?: number;
};

/**
 * Read what a person can act on inside `scope`.
 *
 * A control counts only where a person can reach it:
 *  - it is drawn: not display:none or visibility:hidden (its own or an
 *    ancestor's), and neither it nor anything around it is inert or
 *    aria-hidden. That leaves out the copy a component library keeps to carry
 *    a switch's or a drop-down's value to the form, which nobody can act on;
 *    the switch or drop-down is read instead;
 *  - it is not faded to nothing with presses passing through it (opacity 0
 *    and pointer-events none, as a closed sheet is left);
 *  - it has a size, its own or its parent's;
 *  - it is not cut off: nothing around it that clips without scrolling leaves
 *    it wholly outside, and it is not off the screen with no way to scroll to
 *    it (a fixed panel pushed or translated away, a position off the edge
 *    of the page, or a place that only scrolling a sheet, a dialog, a menu,
 *    the page or anything that scrolls down sideways would show). Being
 *    scrolled down out of view inside something that scrolls is not hidden,
 *    and nor is being along a wide table or a row that scrolls sideways and
 *    not down: a person can scroll to it;
 *  - it is not covered: once scrolled to, the point at its middle is the
 *    control, something inside it, or the element that directly holds it. This is skipped for a
 *    control too small to aim at, and for one that lets presses through (a
 *    disabled button is still a button the form has).
 * A slider, tick box, radio or file input that fails these still counts when
 * what draws it passes them: a slider's input sits inside its thumb, a
 * segmented control's radio under its label, a file input behind the area
 * that opens it. A copy that is itself aria-hidden never does.
 *
 * With `old` the names are those the baseline was first taken with, which
 * must not change. Otherwise a field with no label of its own is named by the
 * label beside it, where the first reading fell back to a placeholder: many
 * fields are labelled only by position, and a placeholder of "6" names
 * nothing. Fields and switches that share a name are also counted, so that
 * one of a pair cannot go unnoticed.
 */
async function inspect(scope: Locator, { old = false, all = false, far = 1000 }: How = {}): Promise<Reading> {
  return scope.evaluate(
    (root, { old, all, far, CHOICE, RADIO }) => {
      const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
      // Figures change from run to run; a control is named by its words.
      const words = (s: string) =>
        clean(
          s
            .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, "(an id)")
            .replace(/[-+−]?\$[\d,]+(\.\d+)?|[-+−]?\d[\d,]*(\.\d+)?%?/g, "#")
        );
      const sized = (el: Element) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };
      const drawn = (el: Element) => {
        if (!el.checkVisibility({ visibilityProperty: true })) return false;
        if (getComputedStyle(el).pointerEvents === "none" && !el.checkVisibility({ opacityProperty: true })) return false;
        return sized(el) || (!!el.parentElement && sized(el.parentElement));
      };
      // Where the control can be brought to: its own box, or the box of
      // whatever scrolls it. Null when something cuts it off for good.
      const within = (el: Element) => {
        const own = el.getBoundingClientRect();
        let box = { left: own.left, top: own.top, right: own.right, bottom: own.bottom };
        let pinned = getComputedStyle(el).position === "fixed";
        for (let up = el.parentElement; up && !pinned; up = up.parentElement) {
          const style = getComputedStyle(up);
          const r = up.getBoundingClientRect();
          const clips = (o: string) => o !== "visible";
          const scrolls = (o: string, more: boolean) => (o === "auto" || o === "scroll") && more;
          if (up !== document.documentElement && up !== document.body) {
            const y = scrolls(style.overflowY, up.scrollHeight > up.clientHeight);
            // Sideways scrolling counts only where it is meant: a wide table
            // or a row of chips. A sheet, dialog or menu, and anything that
            // scrolls down, scrolls sideways only because something in it was
            // pushed out, and nobody would look there.
            const panel = up === root || style.position === "fixed" || /^(dialog|menu)$/.test(up.getAttribute("role") ?? "");
            const x = !panel && !y && scrolls(style.overflowX, up.scrollWidth > up.clientWidth);
            if (clips(style.overflowX)) box = x ? { ...box, left: r.left, right: r.right } : { ...box, left: Math.max(box.left, r.left), right: Math.min(box.right, r.right) };
            if (clips(style.overflowY)) box = y ? { ...box, top: r.top, bottom: r.bottom } : { ...box, top: Math.max(box.top, r.top), bottom: Math.min(box.bottom, r.bottom) };
            if (box.right - box.left < 1 || box.bottom - box.top < 1) return null;
          }
          pinned = style.position === "fixed";
        }
        if (pinned) {
          // Held to the screen: the page's own scrolling cannot bring it back.
          if (box.right < 1 || box.bottom < 1 || box.left > innerWidth - 1 || box.top > innerHeight - 1) return null;
        } else {
          const page = document.documentElement;
          const left = box.left + scrollX;
          const top = box.top + scrollY;
          if (left + (box.right - box.left) < 1 || top + (box.bottom - box.top) < 1) return null;
          // A page scrolls down, never sideways (e2e/mobile-layout.spec.ts holds it to that).
          if (left > page.clientWidth - 1 || top > Math.max(page.scrollHeight, innerHeight) - 1) return null;
        }
        return box;
      };
      const uncovered = (el: Element) => {
        const before = el.getBoundingClientRect();
        if (before.width < 8 || before.height < 8) return true;
        if (getComputedStyle(el).pointerEvents === "none") return true;
        el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return true;
        const hit = document.elementFromPoint(x, y);
        if (!hit) return true;
        return el.contains(hit) || hit === el.parentElement;
      };
      // What draws a control that is not drawn itself: a slider's input is
      // inside its thumb, a tick box or radio under its label, and a file
      // input behind the area that opens it.
      const holder = (el: Element) => {
        if (!(el instanceof HTMLInputElement) || !["range", "radio", "checkbox", "file"].includes(el.type)) return null;
        return el.closest("label") ?? (el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null) ?? el.parentElement;
      };
      const inReach = (el: Element) => drawn(el) && within(el) !== null && uncovered(el);
      const known = new Map<Element, boolean>();
      const reachable = (el: Element) => {
        if (all) return true;
        let yes = known.get(el);
        if (yes === undefined) {
          const held = holder(el);
          yes = !el.closest('[inert], [aria-hidden="true"]') && (inReach(el) || (!!held && inReach(held)));
          known.set(el, yes);
        }
        return yes;
      };
      // The nearest label that is not some other control's: the last one
      // before the control, however far out (a slider's input sits deep
      // inside it), or one just after it, as beside a switch.
      const beside = (el: Element) => {
        let box: Element | null = el.parentElement;
        for (let i = 0; box && root.contains(box) && i < far; i++, box = box.parentElement) {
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
        if (!old && el.matches('input, select, textarea, [role="switch"], [role="radiogroup"]')) {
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
      // How many controls share a name, for fields and switches only: a
      // button repeated down a list is counted by the household's rows.
      const shared = new Map<string, number>();
      const add = (cap: string, countable = false) => {
        out.add(cap);
        if (countable && !old) shared.set(cap, (shared.get(cap) ?? 0) + 1);
      };
      for (const a of root.querySelectorAll("a[href]")) {
        if (!reachable(a)) continue;
        const href = a.getAttribute("href") ?? "";
        if (href.startsWith("#")) continue;
        // An account's own page is one capability whichever account it is,
        // and a link out is one whatever it is asked to look up.
        const to = href.replace(/\/accounts\/[0-9a-f-]{36}/, "/accounts/:id");
        add(`link: ${!old && /^https?:/.test(to) ? to.replace(/[?#].*$/, "") : to}`);
      }
      for (const el of root.querySelectorAll(
        'button, [role="button"], [role="tab"], [role="switch"], [role="menuitem"], [role="radiogroup"], [role="radio"]'
      )) {
        if (!reachable(el)) continue;
        const name = words(labelOf(el));
        if (name) add(`${el.getAttribute("role") ?? "button"}: ${name}`, el.getAttribute("role") === "switch");
      }
      for (const el of root.querySelectorAll("input, select, textarea")) {
        const type = (el as HTMLInputElement).type;
        if (type === "hidden") continue;
        if (!reachable(el)) continue;
        const name = words(labelOf(el));
        // A tick box that stands for one of the household's own rows (an
        // account to link to a goal) is recorded by the kind of row as well,
        // which is in its value, so a whole kind cannot go unnoticed and no
        // household's names are written down.
        const row = !old && type === "checkbox" ? /^([a-z_]+):[0-9a-f-]{36}$/.exec((el as HTMLInputElement).value) : null;
        add(`field(${el.tagName === "INPUT" ? type : el.tagName.toLowerCase()}): ${name || "(unlabelled)"}`, !row);
        if (row) add(`field(checkbox): (the household's own: ${row[1].replace(/_/g, " ")})`);
      }
      for (const [cap, n] of shared) if (n > 1) out.add(`${cap} (${n} of these)`);

      const choices: { name: string; at: number; shows: string; options?: string[]; optionAt?: number[] }[] = [];
      if (!old) {
        [...root.querySelectorAll(CHOICE)].forEach((el, at) => {
          if (!reachable(el)) return;
          const name = words(labelOf(el));
          if (el instanceof HTMLSelectElement) {
            const options = [...el.options].map((o) => clean(o.textContent));
            choices.push({ name, at, shows: clean(el.selectedOptions[0]?.textContent), options, optionAt: options.map((_, i) => i) });
          } else if (el.getAttribute("role") === "radiogroup") {
            // A segment counts when it, or the label that draws it, can be reached.
            const radios = [...el.querySelectorAll(RADIO)].map((r, i) => ({ r, i }));
            const there = radios.filter(({ r }) => reachable(r));
            choices.push({ name, at, shows: "", options: there.map(({ r }) => clean(labelOf(r))), optionAt: there.map(({ i }) => i) });
          } else {
            choices.push({ name, at, shows: clean((el as HTMLElement).innerText) });
          }
        });
      }
      return { caps: [...out].sort(), choices };
    },
    { old, all, far, CHOICE, RADIO }
  );
}

/** A failure that says which page or popup, and which step. */
async function step<T>(where: string, what: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    throw new Error(`${where}: could not ${what}.\n${e instanceof Error ? e.message : String(e)}`);
  }
}

/**
 * Wait for a popup, or a page, to stop moving. A sheet slides in, and read on
 * the way it is somewhere it will not stay: off the screen, where nothing in
 * it counts. It can move two ways. One the browser knows about (CSS and Web
 * Animations), which `arriving` waits to finish; anything that never ends (a
 * spinner) is not waited for. The other is script moving it frame by frame,
 * as src/lib/motion/spring.ts does, which the browser cannot report: so the
 * box is watched until its place and size are the same for `frames` frames
 * running. Nothing is waited for longer than two seconds.
 */
const still = (box: Locator, frames = 3, arriving = false) =>
  box.evaluate(
    async (el, { frames, arriving }) => {
      const frame = () => new Promise((done) => requestAnimationFrame(done));
      const until = performance.now() + 2_000;
      if (arriving) {
        await frame();
        await frame();
        const ending = el
          .getAnimations({ subtree: true })
          .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime))
          .map((a) => a.finished.catch(() => {}));
        await Promise.race([Promise.all(ending), new Promise((done) => setTimeout(done, 2_000))]);
      }
      let last = "";
      for (let same = 0; same < frames && performance.now() < until; ) {
        await frame();
        const r = el.getBoundingClientRect();
        const now = [r.left, r.top, r.width, r.height].map((n) => Math.round(n * 2) / 2).join(" ");
        same = now === last ? same + 1 : 0;
        last = now;
      }
    },
    { frames, arriving }
  );

/** Let what a press changed reach the page before it is read. */
const settle = (page: Page) =>
  page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

/**
 * Load a page and wait until it has finished arriving. Pages stream: for a
 * moment a section waits in a hidden block, and its placeholder in a template,
 * before the browser swaps it in. Read then, a control can be counted twice
 * or not at all.
 */
async function load(page: Page, path: string) {
  await page.goto(path, { waitUntil: "networkidle" });
  await expect(page.locator('template[id^="B:"], [hidden][id^="S:"]'), `${path}: still streaming`).toHaveCount(0);
}

/** One account's own page stands for every account's. */
async function loadFirstAccount(page: Page) {
  await load(page, "/accounts");
  const first = page.locator('a[href^="/accounts/"]').first();
  if (!(await first.count())) return false;
  await load(page, (await first.getAttribute("href"))!);
  return true;
}

/* ───────────────────────────── working a scope ───────────────────────────── */

/** Press something that may be a button or, once it is a segment, a radio whose input is not drawn. */
async function activate(control: Locator) {
  if ((await control.evaluate((el) => el.tagName, undefined, { timeout: ACT })) !== "INPUT") {
    await control.click({ timeout: ACT });
    return;
  }
  // A native radio or tick box: pressed as a person would if it is drawn,
  // and through the page if only its label is.
  await control.check({ timeout: 2_000 }).catch(() => control.dispatchEvent("click", undefined, { timeout: ACT }));
}

/** Open every closed disclosure, so what it holds can be reached. */
async function disclose(page: Page, scope: Locator, where: string) {
  const closed = scope.locator("details:not([open]) > summary").filter({ visible: true });
  for (let i = 0; i < 20 && (await closed.count()) > 0; i++) {
    await step(where, "open a disclosure", () => closed.first().click({ timeout: ACT }));
    await settle(page);
  }
}

/**
 * Turn every switch in the scope one way.
 *
 * This relies on one thing: a switch has the role "switch". Today's is a span
 * with role="switch" and aria-checked; a native one must say so too, as
 * <input type="checkbox" role="switch">, because a bare tick box has the role
 * "checkbox" and would not be found. Playwright then reads whether it is on
 * from aria-checked on the first and from the input itself on the second, and
 * presses it. Nothing else about its markup is used. A switch can reveal
 * another, hence the loop.
 */
async function setSwitches(page: Page, scope: Locator, on: boolean, where: string) {
  for (let pass = 0; pass < 4; pass++) {
    const switches = scope.getByRole("switch").filter({ visible: true });
    const n = await switches.count();
    for (let i = 0; i < n; i++) {
      const one = switches.nth(i);
      if (await one.isDisabled()) continue;
      await step(where, `turn switch ${i + 1} of ${n} ${on ? "on" : "off"}`, () => one.setChecked(on, { timeout: ACT }));
    }
    await settle(page);
    if ((await scope.getByRole("switch").filter({ visible: true }).count()) === n) return;
  }
}

/** Type something into every empty field, because a control can wait for one (a button that needs an address). */
async function fillEmpty(page: Page, scope: Locator, where: string) {
  const empty = await scope.evaluate((root) => {
    const samples: Record<string, string> = {
      text: "1 Main Street",
      search: "1 Main Street",
      number: "1",
      date: "2030-01-01",
      email: "someone@example.com",
      tel: "5550100",
      url: "https://example.com",
    };
    const found: { at: number; value: string }[] = [];
    [...root.querySelectorAll("input, textarea")].forEach((el, at) => {
      const field = el as HTMLInputElement;
      if (field.value || field.disabled || field.readOnly) return;
      if (field.getAttribute("aria-hidden") === "true" || !field.checkVisibility({ visibilityProperty: true })) return;
      const r = field.getBoundingClientRect();
      if (r.width < 8 || r.height < 8) return;
      const numeric = /decimal|numeric/.test(field.getAttribute("inputmode") ?? "");
      const value = el.tagName === "TEXTAREA" ? samples.text : numeric ? samples.number : samples[field.type];
      if (value) found.push({ at, value });
    });
    return found;
  });
  for (const { at, value } of empty) {
    await step(where, `type into field ${at + 1}`, () => scope.locator("input, textarea").nth(at).fill(value, { timeout: ACT }));
  }
  if (empty.length) await settle(page);
}

/**
 * The choices a control offers, and how to pick the nth of them. `control`
 * finds it afresh each time, because picking can redraw the form around it.
 */
async function optionsOf(page: Page, control: () => Promise<Locator>, choice: Choice, where: string) {
  const none = async () => {};
  if (choice.options) {
    const native = (await (await control()).evaluate((el) => el.tagName)) === "SELECT";
    const at = choice.optionAt ?? choice.options.map((_, i) => i);
    return {
      names: choice.options,
      close: none,
      pick: (i: number) =>
        step(where, `choose "${choice.options![i]}" in "${choice.name}"`, async () => {
          if (native) await (await control()).selectOption({ index: at[i] }, { timeout: ACT });
          else await activate((await control()).locator(RADIO).nth(at[i]));
        }),
    };
  }
  const list = page.getByRole("listbox");
  const show = () =>
    step(where, `open the "${choice.name}" drop-down`, () =>
      expect(async () => {
        if (!(await list.isVisible())) await (await control()).click({ timeout: 3_000 });
        await expect(list).toBeVisible({ timeout: 3_000 });
      }).toPass({ timeout: 15_000 })
    );
  await show();
  const names = (await list.getByRole("option").allInnerTexts()).map((s) => s.replace(/\s+/g, " ").trim());
  return {
    names,
    close: () =>
      step(where, `close the "${choice.name}" drop-down`, async () => {
        await page.keyboard.press("Escape");
        await expect(list).toHaveCount(0, { timeout: ACT });
      }),
    pick: (i: number) =>
      step(where, `choose "${names[i]}" in "${choice.name}"`, async () => {
        await show();
        await list.getByRole("option").nth(i).click({ timeout: ACT });
        await expect(list).toHaveCount(0, { timeout: ACT });
      }),
  };
}

type Work = {
  /** Buttons, or segments, that swap one set of fields for another. Never one that saves or deletes. */
  press?: string[];
  /** Type into empty fields. For dialogs only: a page's own fields are left as they are. */
  fill?: boolean;
  /** How far out to look for a label beside an unlabelled field. */
  far?: number;
  /** Also read under the names the baseline was first taken with. For pages, which were. */
  old?: boolean;
};

/**
 * Everything a scope can show. It is read as it stands, with every switch
 * off, with every switch on, and then again for each choice of each drop-down
 * and segmented control, and after each button that swaps its fields. What is
 * returned is all of it, with the choices themselves.
 */
async function explore(page: Page, scope: Locator, where: string, { press = [], fill = false, far, old = false }: Work = {}) {
  const found = new Set<Capability>();
  const note = async () => {
    // A choice can make a sheet taller or shorter, and it springs to its new size.
    await still(scope, 2);
    const reading = await inspect(scope, { far });
    for (const cap of reading.caps) found.add(cap);
    if (old) for (const cap of (await inspect(scope, { old: true, far })).caps) found.add(cap);
    return reading;
  };
  // A choice control is known by its name and which of that name it is.
  const idsOf = (choices: Choice[]) =>
    choices.map((c, i) => `${c.name} [${choices.slice(0, i).filter((o) => o.name === c.name).length}]`);

  await disclose(page, scope, where);
  await note();
  await setSwitches(page, scope, false, where);
  await note();

  /** Per control: each list of choices already gone through, and every choice ever seen in it. */
  const lists = new Map<string, Set<string>>();
  const everSeen = new Map<string, Set<string>>();
  const sweep = async () => {
    await disclose(page, scope, where);
    await setSwitches(page, scope, true, where);
    if (fill) await fillEmpty(page, scope, where);
    for (;;) {
      const { choices } = await note();
      const ids = idsOf(choices);
      // Not yet gone through, or offering a different list than it did: a
      // drop-down's choices can depend on another's (a debt's types, or a
      // cash account's). One whose list is in the page says so itself; one
      // that must be opened gives itself away by showing a choice never seen.
      const next = choices.findIndex((c, i) => {
        const done = lists.get(ids[i]);
        if (!done) return true;
        if (c.options) return !done.has(c.options.join("\n"));
        return c.shows !== "" && !everSeen.get(ids[i])!.has(c.shows);
      });
      if (next < 0) return;
      const choice = choices[next];
      const id = ids[next];
      const control = async () => {
        const now = (await inspect(scope, { far })).choices;
        const i = idsOf(now).indexOf(id);
        expect(i, `${where}: "${choice.name}" went away while it was being read`).toBeGreaterThanOrEqual(0);
        return scope.locator(CHOICE).nth(now[i].at);
      };
      const { names, pick, close } = await optionsOf(page, control, choice, where);
      expect(names.length, `${where}: "${choice.name}" offers nothing`).toBeGreaterThan(0);
      const done = lists.get(id) ?? new Set<string>();
      const seen = everSeen.get(id) ?? new Set<string>();
      lists.set(id, done);
      everSeen.set(id, seen);
      for (const name of [...names, choice.shows]) seen.add(name);
      if (done.has(names.join("\n"))) {
        await close();
        continue;
      }
      done.add(names.join("\n"));
      for (const [i, option] of names.entries()) {
        if (!OWN_ROWS.includes(choice.name)) found.add(`option(${choice.name}): ${option}`);
        await pick(i);
        // A choice can reveal fields, switches and other choice controls.
        await sweep();
      }
    }
  };
  await sweep();

  for (const name of press) {
    const control = scope
      .getByRole("button", { name, exact: true })
      .or(scope.getByRole("radio", { name, exact: true }))
      .first();
    await step(where, `press "${name}"`, () => activate(control));
    await settle(page);
    await sweep();
  }
  return [...found].sort();
}

/* ─────────────────────────────────── pages ─────────────────────────────────── */

/**
 * The few page entries that cannot be reached at desktop width and are still
 * required: "<page> | <entry>" -> why. They are looked for among everything
 * in the page, seen or not. The list is fixed: recording never adds to it,
 * and each line is there for a reviewer to read.
 */
const readUnseen = () => JSON.parse(readFileSync(UNSEEN, "utf8")) as Record<string, string>;

/**
 * A page, worked through as a person could: every reading counts only what
 * can be reached, under the names the baseline was first taken with and
 * under the better ones. The entries unseen.json lists are then added if
 * they are anywhere in the page.
 *
 * Some controls are fetched after the page loads, and on a busy machine a
 * single early read reported three of them as lost, so while something
 * expected is missing the page is read again, for as long as `patience`
 * lasts. That is one allowance for all the pages together: a loss spread
 * over many of them must end as the list of what is missing, not as a
 * timeout.
 */
async function readPage(page: Page, route: string, expected: Capability[], patience: { left: number }): Promise<Capability[]> {
  const found = new Set<Capability>();
  const html = page.locator("html");
  const unseen = Object.keys(readUnseen())
    .filter((entry) => entry.startsWith(`${route} | `))
    .map((entry) => entry.slice(route.length + 3));
  for (;;) {
    const began = Date.now();
    if (unseen.length) {
      const everything = new Set((await inspect(html, { old: true, all: true })).caps);
      for (const cap of unseen) if (everything.has(cap)) found.add(cap);
    }
    // A label is looked for a few levels out, not across the whole page.
    for (const cap of await explore(page, html, route, { far: 8, old: true })) found.add(cap);
    if (!expected.some((c) => !found.has(c)) || patience.left <= 0) break;
    await page.waitForTimeout(250);
    patience.left -= Date.now() - began;
  }
  return [...found].sort();
}

async function collect(page: Page, expected: Record_ = {}): Promise<Record_> {
  const all: Record_ = {};
  const patience = { left: 20_000 };
  for (const route of DASHBOARD_ROUTES) {
    await load(page, route);
    all[route] = await readPage(page, route, expected[route] ?? [], patience);
  }
  if (await loadFirstAccount(page)) {
    all["/accounts/:id"] = await readPage(page, "/accounts/:id", expected["/accounts/:id"] ?? [], patience);
  }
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
  open?: ((page: Page) => Locator)[];
  /** Or, for a part of the page that appears after something is done: do it, and return that part. */
  reach?: (page: Page) => Promise<Locator>;
  /** Buttons inside it that swap one set of fields for another. Never one that saves or deletes. */
  press?: string[];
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

/** A bank statement with a balance and nothing private in it: the one e2e/statement-import.spec.ts uploads. */
const STATEMENT = `OFXHEADER:100
DATA:OFXSGML
VERSION:102

<OFX>
<SIGNONMSGSRSV1><SONRS><FI><ORG>First National<FID>9</FI></SONRS></SIGNONMSGSRSV1>
<BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>USD
<BANKACCTFROM><ACCTID>000123456789<ACCTTYPE>CHECKING</BANKACCTFROM>
<LEDGERBAL><BALAMT>4200.10<DTASOF>20260920</LEDGERBAL>
</STMTRS></STMTTRNRS></BANKMSGSRSV1>
</OFX>`;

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
    // By name these are the household's accounts; each is also recorded by its kind.
    rows: [[/^field\(checkbox\): (?!\(the household's own: )/, "field(checkbox): (an account to link)"]],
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
  },
  {
    route: "/settings",
    name: "Edit Contribution",
    title: /^Edit Contribution$/,
    open: [icon("pencil")],
  },
  { route: "/net-worth", name: "Add Property", title: /^Add Property$/, open: [button("Add Property")] },
  { route: "/net-worth", name: "Edit Property", title: /^Edit Property$/, open: [editRow("real_estate")] },
  { route: "/net-worth", name: "Add Cash Account", title: /^Add Cash Account$/, open: [button("Add Cash Account")] },
  { route: "/net-worth", name: "Edit Cash Account", title: /^Edit Cash Account$/, open: [editRow("cash")] },
  { route: "/net-worth", name: "Add Vehicle", title: /^Add Vehicle$/, open: [button("Add Vehicle")] },
  { route: "/net-worth", name: "Edit Vehicle", title: /^Edit Vehicle$/, open: [editRow("vehicle")] },
  { route: "/net-worth", name: "Add Debt", title: /^Add Debt$/, open: [button("Add Debt")] },
  { route: "/net-worth", name: "Edit Debt", title: /^Edit Debt$/, open: [editRow("debt")] },
  { route: "/projections", name: "Market scenario", title: /^Market scenario$/, open: [button(/^Market scenario/)], phoneOnly: true },
  { route: "/projections", name: "Social Security", title: /^Social Security$/, open: [button(/^Social Security/)], phoneOnly: true },
  { route: "/projections", name: "Withdrawal method", title: /^Withdrawal method$/, open: [button(/^Withdrawal method/)], phoneOnly: true },
  { route: "/projections", name: "Spending & rate", title: /^Spending & rate$/, open: [button(/^Spending & rate/)], phoneOnly: true },
  {
    // Not a dialog: the panel the import page shows once it has read a
    // statement, with the choices of where its balance goes. Read, never imported.
    route: "/import",
    name: "Statement to import",
    reach: async (page) => {
      await page.setInputFiles('input[type="file"]', {
        name: "statement.ofx",
        mimeType: "application/x-ofx",
        buffer: Buffer.from(STATEMENT, "utf8"),
      });
      const card = page.getByTestId("statement-card");
      await expect(card, "/import: the uploaded statement was not read").toBeVisible({ timeout: 15_000 });
      return card;
    },
  },
];

const keyOf = (popup: Popup) => `${popup.route} # ${popup.name}`;
/** A popup's entries are under "<page> # <name>"; a page's under "<page>". */
const isPopupKey = (key: string) => key.includes(" # ");
const PHONE_ONLY = new Set(POPUPS.filter((p) => p.phoneOnly).map(keyOf));

/** Anything a popup can leave open over the page. */
const overlays = (page: Page) => page.locator('[role="dialog"], [role="menu"], [role="listbox"]');

/**
 * Open a popup and return it. The page is loaded afresh unless the last popup
 * came from the same page and closed cleanly, which leaves the page as it was:
 * demo mode saves nothing, and nothing here presses a button that would.
 */
async function openPopup(page: Page, popup: Popup, last?: Popup): Promise<Locator> {
  let ready = false;
  if (last?.route === popup.route && !last.reach && !popup.reach) {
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
      expect(await loadFirstAccount(page), "no account to open: is the demo household seeded?").toBe(true);
    } else {
      await load(page, popup.route);
    }
  }
  if (popup.reach) return popup.reach(page);

  const box = page.getByRole(popup.role ?? "dialog");
  const opened = popup.title ? box.getByRole("heading", { name: popup.title }) : box;
  const steps = popup.open ?? [];
  for (const [i, press] of steps.entries()) {
    const next = i + 1 < steps.length ? steps[i + 1](page) : opened;
    // A button can be on the page before it answers, so press until it does.
    await expect(async () => {
      if (!(await next.isVisible())) await press(page).click({ timeout: 3_000 });
      await expect(next).toBeVisible({ timeout: 3_000 });
    }, `${keyOf(popup)}: could not be opened (step ${i + 1} of ${steps.length})`).toPass({ timeout: 30_000 });
  }
  await expect(box, `${keyOf(popup)}: more than one popup is open`).toHaveCount(1);
  await still(box, 6, true);
  return box;
}

async function readPopup(page: Page, popup: Popup, last?: Popup): Promise<Capability[]> {
  const box = await openPopup(page, popup, last);
  const found = await explore(page, box, keyOf(popup), { press: popup.press, fill: true });
  const rows = popup.rows ?? [];
  const caps = [...new Set(found.map((cap) => rows.find(([row]) => row.test(cap))?.[1] ?? cap))].sort();
  expect(caps.length, `${keyOf(popup)}: opened, but nothing in it could be read`).toBeGreaterThan(0);
  return caps;
}

async function collectPopups(page: Page, which: Popup[]): Promise<Record_> {
  const all: Record_ = {};
  for (const [i, popup] of which.entries()) all[keyOf(popup)] = await readPopup(page, popup, which[i - 1]);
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

const only = (record: Record_, keep: (key: string) => boolean): Record_ =>
  Object.fromEntries(Object.entries(record).filter(([key]) => keep(key)));
const flat = (record: Record_) => Object.entries(record).flatMap(([key, caps]) => caps.map((c) => `${key} | ${c}`));

type Width = "desktop" | "phone";
/** Whether a key in the record is something that exists, and is checked, at a width. */
const existsAt = (width: Width) => (key: string) => (width === "desktop" ? !PHONE_ONLY.has(key) : isPopupKey(key));

/**
 * Everything in this check's part of the baseline that is neither in `now`
 * nor recorded as moved. A move must name where it went, and that must exist
 * at the width being checked: in what was just read or, when it went
 * somewhere another check reads at this same width (out of a page and into a
 * dialog), in the baseline, which that check holds the app to. A desktop
 * control cannot move into a sheet only a phone has, and a dialog's cannot
 * move onto a page, which is never read at a phone's width. A reason that is
 * not a place is accepted only when it says why in words.
 */
function missingFrom(
  mine: (key: string) => boolean,
  now: Record_,
  width: Width,
  baseline: Record_ = readBaseline(),
  moved: Record<string, string> = readMoved()
): string[] {
  const present = new Set(flat(now));
  const elsewhere = new Set(flat(only(baseline, (key) => !mine(key) && existsAt(width)(key))));
  return flat(only(baseline, mine)).filter((entry) => {
    if (present.has(entry)) return false;
    const to = moved[entry];
    return !(to && (present.has(to) || elsewhere.has(to) || to.startsWith("because ")));
  });
}

const updating = process.env.UPDATE_CAPABILITIES === "1";
const POPUP_ROUTES = [...new Set(POPUPS.map((p) => p.route))];

test.describe("capability parity", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "measured once, in Chromium");
  // Side by side when checking. One after another when recording, since each
  // adds to the same file. The popups are checked a page at a time, so each
  // check is short: the longest takes about half a minute, and a control that
  // will not answer fails by name within seconds (ACT), long before the
  // timeout, which is only the outer limit.
  test.describe.configure({ mode: updating ? "default" : "parallel", timeout: 180_000 });

  test.describe("at a desktop width", () => {
    // Where the full navigation is on screen; the phone layouts are covered
    // by the layout suites, and the dialogs again below.
    test.use({ viewport: { width: 1280, height: 900 } });

    test("every page keeps everything a person could do before the redesign", async ({ page }) => {
      await enterDemoMode(page);
      if (updating) return addToBaseline(await collect(page));

      const mine = (key: string) => !isPopupKey(key);
      const baseline = only(readBaseline(), mine);
      const moved = readMoved();
      // What was moved away on purpose is not worth waiting for.
      const stays = Object.fromEntries(
        Object.entries(baseline).map(([route, caps]) => [route, caps.filter((c) => !moved[`${route} | ${c}`])])
      );
      const missing = missingFrom(mine, await collect(page, stays), "desktop");
      expect(
        missing,
        `These capabilities existed before the redesign and are gone. Restore them, or record where each moved in e2e/capabilities/moved.json:\n${missing.join("\n")}`
      ).toEqual([]);
    });

    for (const route of POPUP_ROUTES) {
      const here = POPUPS.filter((p) => p.route === route && !p.phoneOnly);
      if (!here.length) continue;
      test(`${route}: every dialog and menu keeps every field and action`, async ({ page }) => {
        await enterDemoMode(page);
        const now = await collectPopups(page, here);
        if (updating) return addToBaseline(now);

        const missing = missingFrom((key) => key.startsWith(`${route} # `) && !PHONE_ONLY.has(key), now, "desktop");
        expect(
          missing,
          `These fields and actions were in a dialog or menu and are gone. Restore them, or record where each moved in e2e/capabilities/moved.json:\n${missing.join("\n")}`
        ).toEqual([]);
      });
    }
  });

  test.describe("at a phone's width", () => {
    // The pages are measured once, above. The dialogs are measured twice,
    // because this is the width at which a dialog becomes a sheet (#86), and
    // a sheet must hold every field and action the dialog held.
    test.use({ viewport: { width: 390, height: 844 } });

    for (const route of POPUP_ROUTES) {
      test(`${route}: every dialog, sheet and menu keeps every field and action`, async ({ page }) => {
        await enterDemoMode(page);
        const now = await collectPopups(page, POPUPS.filter((p) => p.route === route));
        // Only the sheets that exist at this width alone are recorded from
        // here. The rest were recorded at desktop width and must be met.
        if (updating) addToBaseline(only(now, (key) => PHONE_ONLY.has(key)));

        const missing = missingFrom((key) => key.startsWith(`${route} # `), now, "phone");
        expect(
          missing,
          `These fields and actions were recorded in a dialog, sheet or menu and are not in it at a phone's width. Restore them, or record where each moved in e2e/capabilities/moved.json:\n${missing.join("\n")}`
        ).toEqual([]);
      });
    }

    test("a field or action that cannot be seen does not count", async ({ page }) => {
      // The way a sheet would lose one without removing it: still in the
      // page, hidden at this width.
      await enterDemoMode(page);
      const debt = POPUPS.find((p) => keyOf(p) === "/net-worth # Add Debt")!;
      const box = await openPopup(page, debt);
      const before = (await inspect(box)).caps;
      expect(before).toContain("field(number): Balance ($)");
      expect(before).toContain("combobox: Debt Type");
      expect(before).toContain("button: Add Debt");

      await box.evaluate((root) => {
        for (const el of root.querySelectorAll<HTMLElement>('input, button, [role="combobox"]')) el.style.display = "none";
      });
      expect((await inspect(box)).caps, "controls hidden with display:none are still being counted").toEqual([]);

      // Hidden another way: the form collapsed to nothing, as a closed section is.
      await box.evaluate((root) => {
        for (const el of root.querySelectorAll<HTMLElement>('input, button, [role="combobox"]')) el.style.display = "";
        const form = root.querySelector("form")!;
        form.style.height = "0";
        form.style.overflow = "hidden";
      });
      expect((await inspect(box)).caps, "controls inside a collapsed form are still being counted").toEqual([
        "button: Close",
      ]);

      // And a third: one field pushed off the side of the screen. The dialog
      // can then be scrolled sideways to it, which nobody would think to do.
      await box.evaluate((root) => {
        const form = root.querySelector("form")!;
        form.style.height = "";
        form.style.overflow = "";
        root.querySelector<HTMLElement>('input[name="currentBalance"]')!.style.transform = "translateX(200vw)";
      });
      const pushed = (await inspect(box)).caps;
      expect(pushed, "a field pushed off the side of the screen is still being counted").not.toContain("field(number): Balance ($)");
      expect(before.filter((cap) => !pushed.includes(cap))).toEqual(["field(number): Balance ($)"]);
    });
  });

  test("every dialog in the record is still one this file opens", () => {
    // Taken out of the list above, a dialog would otherwise never be looked for again.
    const known = new Set(POPUPS.map(keyOf));
    expect(
      Object.keys(readBaseline()).filter((key) => isPopupKey(key) && !known.has(key)),
      "These are in the baseline and no longer in this file's list of dialogs, so nothing checks them"
    ).toEqual([]);
  });

  test("a control cannot be recorded as moved to a width it is not checked at", () => {
    const sheet = [...PHONE_ONLY][0];
    const baseline = {
      "/dashboard": ["button: Was on the page"],
      [sheet]: ["button: Only in a phone's sheet"],
      "/settings # Add Contribution": ["field(text): Was in the dialog"],
      "/settings": ["field(text): Now on the page"],
    };
    const moved = {
      "/dashboard | button: Was on the page": `${sheet} | button: Only in a phone's sheet`,
      "/settings # Add Contribution | field(text): Was in the dialog": "/settings | field(text): Now on the page",
    };
    const pages = { "/dashboard": [], "/settings": ["field(text): Now on the page"] };
    const dialog = { "/settings # Add Contribution": [] };

    // Off a desktop page and into a sheet only a phone has: gone, at desktop.
    expect(missingFrom((key) => !isPopupKey(key), pages, "desktop", baseline, moved)).toEqual([
      "/dashboard | button: Was on the page",
    ]);
    // Out of a dialog and onto its page: fine at desktop, where the page is read...
    expect(missingFrom((key) => key.startsWith("/settings # "), dialog, "desktop", baseline, moved)).toEqual([]);
    // ...and gone at a phone's width, where it is not.
    expect(missingFrom((key) => key.startsWith("/settings # "), dialog, "phone", baseline, moved)).toEqual([
      "/settings # Add Contribution | field(text): Was in the dialog",
    ]);
  });

  test("a control hidden on a page does not count, whenever it was recorded", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await enterDemoMode(page);
    await load(page, "/accounts");
    const before = await readPage(page, "/accounts", [], { left: 0 });
    // One from the first record and one added since.
    expect(before).toContain("button: Sync now");
    expect(before).toContain("combobox: Account to import into");
    expect(readBaseline()["/accounts"]).toEqual(expect.arrayContaining(["button: Sync now", "combobox: Account to import into"]));

    await load(page, "/accounts");
    await page.getByRole("button", { name: "Sync now", exact: true }).evaluate((el) => el.setAttribute("hidden", ""));
    await page.getByRole("combobox", { name: "Account to import into" }).evaluate((el) => el.setAttribute("hidden", ""));
    const after = await readPage(page, "/accounts", [], { left: 0 });
    expect(after).not.toContain("button: Sync now");
    expect(after).not.toContain("combobox: Account to import into");
    // What unseen.json excuses is still found, and nothing else is let through.
    expect(before.filter((cap) => !after.includes(cap)).sort()).toEqual(
      ["button: Sync now", "combobox: Account to import into"].sort()
    );
  });

  test("the reader works on the markup the next changes bring", async ({ page }) => {
    // The redesign turns the switch into the browser's own, and some
    // drop-downs and pairs of buttons into segmented controls, inside sheets
    // that slide up from below the screen, moved frame by frame by script.
    // This guard has to read those without being edited by the change it is
    // guarding, so it is run here against a sheet built that way, which waits
    // below the screen and slides in on a spring when told to: a native switch, a segmented control whose radios are not
    // drawn, one made of buttons, one as the component library renders it, a
    // browser select, fields that appear for one answer only, a pair of
    // fields with one name, and every way of keeping a control in the page
    // while putting it out of reach.
    await page.setContent(`
      <style>
        .sr { position: absolute; width: 1px; height: 1px; opacity: 0; clip-path: inset(50%); }
        [role="dialog"] { position: fixed; top: 20px; left: 20px; width: 340px; max-height: 500px; overflow-y: auto; background: white; transform: translateY(150vh); }
      </style>
      <div role="dialog" aria-label="Made up">
        <label for="loan">Has a loan</label>
        <input id="loan" type="checkbox" role="switch" />
        <div id="loan-fields" hidden><label for="balance">Loan balance</label><input id="balance" type="number" /></div>

        <div role="radiogroup" aria-label="Method">
          <label><input class="sr" type="radio" name="method" value="percent" checked />Percent</label>
          <label><input class="sr" type="radio" name="method" value="fixed" />Fixed</label>
          <label style="display:none"><input class="sr" type="radio" name="method" value="gone" />Segment hidden with its label</label>
        </div>
        <div id="percent"><label for="p">Percent of salary</label><input id="p" type="number" /></div>
        <div id="fixed" hidden><label for="a">Amount</label><input id="a" type="number" /></div>

        <span id="kind">Kind</span>
        <div role="radiogroup" aria-labelledby="kind">
          <button type="button" role="radio" aria-checked="true">Build toward</button>
          <button type="button" role="radio" aria-checked="false">Pay down</button>
          <button type="button" role="radio" aria-checked="false" style="display:none">Segment hidden</button>
        </div>
        <div id="pay" hidden><label for="t">Target balance</label><input id="t" type="number" /></div>

        <div role="radiogroup" aria-label="Owner">
          <span role="radio" aria-checked="true" tabindex="0">Mine</span>
          <input type="radio" aria-hidden="true" tabindex="-1" style="position:absolute; opacity:0; pointer-events:none; margin:0" />
          <span role="radio" aria-checked="false" tabindex="-1">Spouse</span>
          <input type="radio" aria-hidden="true" tabindex="-1" style="position:absolute; opacity:0; pointer-events:none; margin:0" />
        </div>

        <label for="often">Frequency</label>
        <select id="often"><option>Monthly</option><option>Yearly</option></select>
        <div id="yearly" hidden><label for="m">Month paid</label><input id="m" /></div>

        <div><label>Years</label><input type="number" /></div>
        <div><label>Years</label><input type="number" /></div>

        <div style="display:none"><label for="gone">Hidden at this width</label><input id="gone" /></div>
        <div style="height:0; overflow:hidden"><button type="button">Collapsed away</button></div>
        <div inert><button type="button">Inert</button></div>
        <button type="button" style="opacity:0; pointer-events:none">Faded out</button>
        <button type="button" style="position:fixed; left:-9999px">Off the edge</button>
        <div style="position:fixed; left:0; right:0; bottom:0; transform:translateY(200vh)"><button type="button">Slid away</button></div>
        <div style="max-height:20px; overflow:hidden"><p style="height:60px; margin:0"></p><button type="button">Below a fold that does not scroll</button></div>
        <div style="transform:translateX(200vw)"><button type="button">Pushed out sideways</button></div>
        <div style="width:300px; overflow-x:auto; white-space:nowrap">
          <span style="display:inline-block; width:600px"></span><button type="button">Last chip in a row that scrolls</button>
        </div>
        <button type="button" aria-hidden="true">Hidden from everyone</button>
        <div style="position:relative; height:30px">
          <button type="button" style="height:30px">Covered</button>
          <div style="position:absolute; inset:0; background:white"></div>
        </div>

        <div style="height:900px"></div>
        <button type="button">Save</button>
      </div>
      <script>
        const show = (id, on) => (document.getElementById(id).hidden = !on);
        document.getElementById("loan").addEventListener("change", (e) => show("loan-fields", e.target.checked));
        for (const r of document.querySelectorAll('input[name="method"]'))
          r.addEventListener("change", () => { show("percent", r.value === "percent"); show("fixed", r.value === "fixed"); });
        for (const group of document.querySelectorAll('[role="radiogroup"]'))
          for (const b of group.querySelectorAll('[role="radio"]'))
            b.addEventListener("click", () => {
              for (const o of group.querySelectorAll('[role="radio"]')) o.setAttribute("aria-checked", String(o === b));
              if (b.textContent === "Pay down" || b.textContent === "Build toward") show("pay", b.textContent === "Pay down");
            });
        document.getElementById("often").addEventListener("change", (e) => show("yearly", e.target.value === "Yearly"));

        // The spring of src/lib/motion/spring.ts at its 0.35 s response,
        // critically damped, stepped on requestAnimationFrame.
        window.slideIn = () => {
          const sheet = document.querySelector('[role="dialog"]');
          const from = innerHeight * 1.5, rate = (2 * Math.PI) / 0.35, start = performance.now();
          const step = (now) => {
            const t = (now - start) / 1000;
            const y = from * (1 + rate * t) * Math.exp(-rate * t);
            if (y < 0.25) { sheet.style.transform = "none"; window.arrived = true; return; }
            sheet.style.transform = "translateY(" + y + "px)";
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        };
      </script>
    `);
    const sheet = page.getByRole("dialog");
    // Below the screen, nothing in it can be reached...
    expect((await inspect(sheet)).caps).toEqual([]);
    // ...and once it is told to slide in, the first reading after the wait
    // every popup gets is the whole of what it holds at rest.
    await page.evaluate(() => (window as unknown as { slideIn: () => void }).slideIn());
    await still(sheet, 6, true);
    const first = (await inspect(sheet)).caps;
    await page.waitForFunction(() => (window as unknown as { arrived?: boolean }).arrived === true);
    expect(first).toEqual((await inspect(sheet)).caps);
    expect(first).toEqual(expect.arrayContaining(["button: Save", "switch: Has a loan", "field(select): Frequency"]));

    const began = Date.now();
    const found = await explore(page, page.getByRole("dialog"), "a made-up dialog", { press: ["Pay down"], fill: true });
    expect(found).toEqual(
      [
        // The last chip is along a row that scrolls sideways, and "Save" is
        // far below the fold of a sheet that scrolls down: both reachable.
        "button: Last chip in a row that scrolls",
        "button: Save",
        "field(checkbox): Has a loan",
        "field(number): Amount",
        "field(number): Loan balance",
        "field(number): Percent of salary",
        "field(number): Target balance",
        "field(number): Years",
        "field(number): Years (2 of these)",
        "field(radio): Fixed",
        "field(radio): Percent",
        "field(select): Frequency",
        "field(text): Month paid",
        "option(Frequency): Monthly",
        "option(Frequency): Yearly",
        "option(Kind): Build toward",
        "option(Kind): Pay down",
        "option(Method): Fixed",
        "option(Method): Percent",
        "option(Owner): Mine",
        "option(Owner): Spouse",
        "radio: Build toward",
        "radio: Mine",
        "radio: Pay down",
        "radio: Spouse",
        "radiogroup: Kind",
        "radiogroup: Method",
        "radiogroup: Owner",
        "switch: Has a loan",
      ].sort()
    );
    // The library's hidden inputs are not waited on as if they were choices.
    expect(Date.now() - began, "reading a small dialog took far too long").toBeLessThan(20_000);
  });
});
