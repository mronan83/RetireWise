"use client"

import * as React from "react"
import { Dialog as SheetPrimitive } from "@base-ui/react/dialog"

import { usePathname } from "next/navigation"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { useIsCompact } from "@/lib/hooks/use-media-query"
import { animateSpring, type Animation as Spring, type SpringConfig } from "@/lib/motion/spring"
import {
  DRAG_SLOP,
  PAGE_SCALE,
  SHEET_DISMISS,
  SHEET_OPEN,
  dragVerdict,
  releaseVelocity,
  sheetOffset,
  sheetProgress,
  sheetRelease,
} from "@/lib/motion/sheet"
import { XIcon } from "lucide-react"

/**
 * A sheet that follows the finger (ADR-038).
 *
 * On a phone every dialog is one of these: anchored to the bottom edge, with
 * a grabber, moved by `transform` so its layout box stays where it rests. It
 * rises on a spring, follows a pull, and on release goes whichever way the
 * flick was headed; it can be caught again while it is still moving. The
 * numbers are in src/lib/motion/sheet.ts. A desktop never comes through here.
 *
 * It is still the Dialog primitive, so Escape, the close button, a press on
 * the dimmed page, the focus trap and the return of focus are the library's.
 */

type Actions = SheetPrimitive.Root.Actions;
const SheetActions = React.createContext<React.RefObject<Actions | null> | null>(null);

/** The way to close a dialog from inside it, handed to its content. */
function useSheetActions(given?: React.RefObject<Actions | null>) {
  const own = React.useRef<Actions | null>(null);
  return given ?? own;
}

/**
 * Where a pull never starts: a slider, which is dragged itself (the finger is
 * on its thumb or track, not on the input inside), and anything typed in,
 * where a drag moves the caret or selects.
 */
const NO_PULL =
  '[data-slot="slider"], [role="slider"], input, textarea, select, [contenteditable=""], [contenteditable="true"], [data-no-sheet-pull]';
const HANDLE = '[data-slot="sheet-grabber"], [data-slot="sheet-header"], [data-slot="dialog-header"]';
const PRESSABLE = "button, a, input, select, textarea, label";
const PAGE = '[data-slot="app-page"]';

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The page behind an open sheet stands back a little. Scaled about the middle
 * of the screen, wherever the page is scrolled to, and only while a sheet is
 * open: a transform also re-anchors anything fixed inside it, so the layout
 * marks the part of the page that has nothing fixed in view.
 */
const openSheets = new Map<string, number>();
function standBack(key: string, progress: number | null) {
  if (progress === null) openSheets.delete(key);
  else openSheets.set(key, progress);
  const page = document.querySelector<HTMLElement>(PAGE);
  if (!page) return;
  const most = Math.max(0, ...openSheets.values());
  if (most < 0.001) {
    page.style.transform = "";
    page.style.transformOrigin = "";
    page.style.clipPath = "";
    return;
  }
  if (!page.style.transform) {
    // What is on screen becomes a card: cut to the screen, corners rounded,
    // so scaling it down does not bring in the page above and below.
    const box = page.getBoundingClientRect();
    const above = Math.max(0, -box.top);
    const below = Math.max(0, box.bottom - window.innerHeight);
    page.style.transformOrigin = `50% ${window.innerHeight / 2 - box.top}px`;
    page.style.clipPath = `inset(${above}px 0 ${below}px 0 round 12px)`;
  }
  page.style.transform = `scale(${1 - (1 - PAGE_SCALE) * most})`;
}

type Pull = {
  id: number;
  x: number;
  y: number;
  /** Where the sheet was when the finger took it. */
  base: number;
  handle: boolean;
  target: Element;
  /** The sheet is following the finger. */
  active: boolean;
  /** The finger has gone somewhere, rather than only touched. */
  moved: boolean;
  /** Where the sheet was going when it was caught. */
  heading: number;
  samples: { t: number; y: number }[];
};

function createSheetMotion(
  el: HTMLElement,
  opts: { key: string; backdrop: () => HTMLElement | null; isOpen: () => boolean; close: () => void; unmount: () => void }
) {
  let offset: number | null = null;
  let spring: Spring | null = null;
  let heading = 0;
  let hold: Animation | null = null;
  let pull: Pull | null = null;
  let alive = true;
  let leaving = false;
  const height = () => el.offsetHeight;

  const apply = (y: number) => {
    offset = y;
    el.style.transform = y === 0 ? "" : `translate3d(0, ${y}px, 0)`;
    const progress = sheetProgress(y, height());
    const shade = opts.backdrop();
    if (shade) shade.style.opacity = String(progress);
    standBack(opts.key, reducedMotion() ? 0 : progress);
    // Off the screen is gone: the tail of the spring is not waited for.
    if (leaving && y >= height() - 1) gone();
  };

  /** Spring to `to` from wherever it is, at whatever speed it has. */
  const fly = (to: number, config: SpringConfig, velocity?: number, done?: () => void) => {
    const carried = spring?.stop();
    heading = to;
    let finished = false;
    const next = animateSpring({
      from: carried?.x ?? offset ?? to,
      to,
      velocity: velocity ?? carried?.v ?? 0,
      config,
      onUpdate: apply,
      onDone: () => {
        finished = true;
        spring = null;
        done?.();
      },
    });
    spring = finished ? null : next;
  };

  // The library unmounts a closed dialog once the browser reports no
  // animation on it, and it cannot see a spring. So while the sheet is
  // leaving it holds an animation that changes nothing, and ends it once the
  // sheet is off the screen.
  const release = () => {
    hold?.finish();
    hold = null;
  };

  // A close always completes. The library waits for an animation frame
  // before it looks at the dialog again, and for the held animation to
  // report that it has finished; a browser that is not drawing gives it
  // neither. So a clock stands behind both: shortly after the sheet is off
  // the screen, and a second after it was told to go at the latest, a dialog
  // still mounted is unmounted here, which puts the page back as it was.
  let closing: ReturnType<typeof setTimeout> | undefined;
  let out = false;
  const force = () => {
    closing = undefined;
    if (!alive || opts.isOpen()) return;
    spring?.stop();
    spring = null;
    release();
    opts.unmount();
  };
  const within = (ms: number) => {
    clearTimeout(closing);
    closing = setTimeout(force, ms);
  };
  /** Off the screen: the library may take it away, and is given a moment to. */
  const gone = () => {
    if (out) return;
    out = true;
    release();
    within(150);
  };

  // A sheet on its way out, and the dimming with it, let presses through to
  // the page, which is usable from the moment the sheet is told to go.
  const yields = (on: boolean) => {
    leaving = on;
    el.style.pointerEvents = on ? "none" : "";
    const shade = opts.backdrop();
    if (shade) shade.style.pointerEvents = on ? "none" : "";
  };

  const present = () => {
    clearTimeout(closing);
    out = false;
    yields(false);
    release();
    if (offset === null) apply(height());
    fly(0, SHEET_OPEN);
  };

  const leave = () => {
    drop();
    // Told twice, it starts again from where it is, holding one animation.
    release();
    out = false;
    within(1000);
    const h = height();
    // A pull that dismissed it has already taken it off the screen.
    if (offset === null || offset >= h - 1) return gone();
    yields(true);
    hold = el.animate([{ outlineOffset: "0px" }, { outlineOffset: "0px" }], { duration: 1000 });
    fly(h, SHEET_DISMISS, undefined, gone);
  };

  /** Gone at once, for a page that is changing underneath. */
  const vanish = () => {
    drop();
    spring?.stop();
    spring = null;
    apply(height());
  };

  const dismissed = () => {
    opts.close();
    // Whoever owns the dialog may keep it open; it must not stay off screen.
    window.setTimeout(() => {
      if (alive && opts.isOpen() && !spring && !pull) fly(0, SHEET_OPEN);
    }, 300);
  };

  const scrolled = (from: Element) => {
    for (let at: Element | null = from; at; at = at === el ? null : at.parentElement) {
      if (at.scrollTop > 0) return true;
    }
    return false;
  };

  function drop() {
    if (!pull) return;
    try {
      el.releasePointerCapture(pull.id);
    } catch {
      // Not captured: a pointer that was never the browser's own.
    }
    pull = null;
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
  }

  const onDown = (e: PointerEvent) => {
    if (pull || !e.isPrimary || e.button !== 0 || !opts.isOpen()) return;
    const target = e.target instanceof Element ? e.target : null;
    if (!target || target.closest(NO_PULL)) return;
    const handle = !!target.closest(HANDLE) && !target.closest(PRESSABLE);
    // A mouse selects text in the body; only the grabber and header pull.
    if (e.pointerType === "mouse" && !handle) return;
    // Caught mid-flight: it stops where it is and is the finger's from here.
    const caught = spring?.stop();
    spring = null;
    pull = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      base: caught?.x ?? offset ?? 0,
      handle,
      target,
      active: !!caught,
      moved: false,
      heading,
      samples: [{ t: e.timeStamp, y: e.clientY }],
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };

  function onMove(e: PointerEvent) {
    if (!pull || e.pointerId !== pull.id) return;
    const dx = e.clientX - pull.x;
    const dy = e.clientY - pull.y;
    if (!pull.moved) {
      const verdict = pull.active
        ? Math.hypot(dx, dy) >= DRAG_SLOP ? "drag" : "wait"
        : dragVerdict({ handle: pull.handle, dx, dy, scrolled: scrolled(pull.target) });
      if (verdict === "leave") return drop();
      if (verdict === "drag") {
        pull.moved = true;
        if (!pull.active) {
          pull.active = true;
          // The wobble before it became a pull is not part of the pull.
          pull.y = e.clientY;
          try {
            el.setPointerCapture(e.pointerId);
          } catch {
            // As above.
          }
        }
      }
    }
    if (!pull.active) return;
    pull.samples.push({ t: e.timeStamp, y: e.clientY });
    if (pull.samples.length > 12) pull.samples.shift();
    apply(sheetOffset(pull.base + e.clientY - pull.y, reducedMotion()));
  }

  const letGo = (velocity: number) => {
    const was = pull;
    drop();
    if (!was?.active) return;
    const h = height();
    // Touched in flight and let go without moving: it carries on.
    const away = was.moved ? sheetRelease(offset ?? 0, velocity, h) === "dismiss" : was.heading !== 0;
    if (away) fly(h, SHEET_DISMISS, velocity, dismissed);
    else fly(0, SHEET_OPEN, velocity);
  };
  function onUp(e: PointerEvent) {
    if (pull && e.pointerId === pull.id) letGo(releaseVelocity(pull.samples, e.timeStamp));
  }
  function onCancel(e: PointerEvent) {
    if (pull && e.pointerId === pull.id) letGo(0);
  }

  // A phone decides between scrolling and our pull on the first touchmove it
  // may still cancel. Claiming it there keeps the gesture; left alone, the
  // browser scrolls and cancels the pointer.
  const onTouchMove = (e: TouchEvent) => {
    if (!pull || !e.cancelable) return;
    const touch = e.touches[0];
    const ours =
      pull.active ||
      (!!touch &&
        dragVerdict({ handle: pull.handle, dx: touch.clientX - pull.x, dy: touch.clientY - pull.y, scrolled: scrolled(pull.target) }) === "drag");
    if (ours) e.preventDefault();
  };

  // The keyboard covers the bottom of the screen without resizing the page,
  // so a sheet pinned to the bottom edge would keep its save button under
  // it. The sheet stands on the keyboard instead (see `sheet-panel`).
  const view = window.visualViewport;
  const fit = () => {
    const covered = view && view.scale <= 1.01 ? Math.max(0, window.innerHeight - view.height - view.offsetTop) : 0;
    el.style.setProperty("--sheet-keyboard", `${Math.round(covered)}px`);
  };
  fit();
  view?.addEventListener("resize", fit);
  view?.addEventListener("scroll", fit);
  el.addEventListener("pointerdown", onDown);
  el.addEventListener("touchmove", onTouchMove, { passive: false });

  return {
    present,
    leave,
    vanish,
    destroy() {
      alive = false;
      clearTimeout(closing);
      drop();
      spring?.stop();
      spring = null;
      release();
      view?.removeEventListener("resize", fit);
      view?.removeEventListener("scroll", fit);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("touchmove", onTouchMove);
      el.style.transform = "";
      el.style.removeProperty("--sheet-keyboard");
      const shade = opts.backdrop();
      if (shade) {
        shade.style.opacity = "";
        shade.style.pointerEvents = "";
      }
      el.style.pointerEvents = "";
      standBack(opts.key, null);
    },
  };
}

/**
 * The element a dialog's content is drawn in. With `pulls` off it is a plain
 * div, which is all a desktop gets.
 */
function SheetSurface({
  pulls,
  open,
  backdrop,
  ref,
  ...props
}: React.ComponentProps<"div"> & {
  pulls: boolean;
  open: boolean;
  backdrop: React.RefObject<HTMLDivElement | null>;
}) {
  const el = React.useRef<HTMLDivElement | null>(null);
  const motion = React.useRef<ReturnType<typeof createSheetMotion> | null>(null);
  const actions = React.useContext(SheetActions);
  const key = React.useId();
  const isOpen = React.useRef(open);
  const pathname = usePathname();
  const cameFrom = React.useRef(pathname);

  React.useLayoutEffect(() => {
    isOpen.current = open;
  }, [open]);

  React.useLayoutEffect(() => {
    if (!pulls || !el.current) return;
    const made = createSheetMotion(el.current, {
      key,
      backdrop: () => backdrop.current,
      isOpen: () => isOpen.current,
      close: () => actions?.current?.close(),
      unmount: () => actions?.current?.unmount(),
    });
    motion.current = made;
    return () => {
      made.destroy();
      motion.current = null;
    };
  }, [pulls, key, backdrop, actions]);

  React.useLayoutEffect(() => {
    if (open) motion.current?.present();
    else motion.current?.leave();
  }, [open, pulls]);

  // Nothing stays open while one page gives way to the next (ADR-035).
  React.useLayoutEffect(() => {
    if (cameFrom.current === pathname) return;
    cameFrom.current = pathname;
    if (!motion.current || !isOpen.current) return;
    motion.current.vanish();
    actions?.current?.close();
  }, [pathname, actions]);

  const attach = React.useCallback(
    (node: HTMLDivElement | null) => {
      el.current = node;
      if (typeof ref === "function") {
        const undo = ref(node);
        if (typeof undo === "function") {
          return () => {
            el.current = null;
            undo();
          };
        }
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref]
  );

  return <div {...props} ref={attach} />;
}

/** The pill at the top of a sheet that says it can be pulled. */
function SheetGrabber() {
  return (
    <div
      data-slot="sheet-grabber"
      aria-hidden
      className="absolute top-0 left-1/2 flex h-5 w-24 -translate-x-1/2 touch-none justify-center pt-1.5 select-none"
    >
      <span className="h-[5px] w-9 rounded-full bg-muted-foreground/40" />
    </div>
  );
}

function Sheet({ actionsRef, ...props }: SheetPrimitive.Root.Props) {
  const actions = useSheetActions(actionsRef);
  return (
    <SheetActions value={actions}>
      <SheetPrimitive.Root data-slot="sheet" actionsRef={actions} {...props} />
    </SheetActions>
  );
}

function SheetTrigger({ ...props }: SheetPrimitive.Trigger.Props) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetClose({ ...props }: SheetPrimitive.Close.Props) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />
}

function SheetPortal({ ...props }: SheetPrimitive.Portal.Props) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />
}

function SheetOverlay({ className, ...props }: SheetPrimitive.Backdrop.Props) {
  return (
    <SheetPrimitive.Backdrop
      data-slot="sheet-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-black/50 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0",
        className
      )}
      {...props}
    />
  )
}

function SheetContent({
  className,
  children,
  side = "right",
  showCloseButton = true,
  ...props
}: SheetPrimitive.Popup.Props & {
  side?: "top" | "right" | "bottom" | "left"
  showCloseButton?: boolean
}) {
  const compact = useIsCompact()
  // From the bottom edge of a phone it follows the finger; from any other
  // edge, or on a desktop, it slides as it always has.
  const pulls = compact && side === "bottom"
  const backdrop = React.useRef<HTMLDivElement | null>(null)
  return (
    <SheetPortal>
      <SheetOverlay ref={backdrop} className={pulls ? "transition-none" : undefined} />
      <SheetPrimitive.Popup
        data-slot="sheet-content"
        data-side={side}
        data-sheet={pulls ? "bottom" : undefined}
        className={cn(
          pulls
            ? "sheet-panel z-50 flex flex-col gap-4 rounded-t-2xl border-t bg-card bg-clip-padding text-sm text-card-foreground outline-none safe-inset-bottom"
            : "fixed z-50 flex flex-col gap-4 overflow-y-auto overscroll-contain bg-card bg-clip-padding text-sm text-card-foreground shadow-xl transition duration-200 ease-in-out safe-inset-bottom data-[side=left]:safe-inset-top data-[side=right]:safe-inset-top data-[side=top]:safe-inset-top data-ending-style:opacity-0 data-starting-style:opacity-0 data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:max-h-[85dvh] data-[side=bottom]:border-t data-[side=bottom]:data-ending-style:translate-y-[2.5rem] data-[side=bottom]:data-starting-style:translate-y-[2.5rem] data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-dvh data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=left]:data-ending-style:translate-x-[-2.5rem] data-[side=left]:data-starting-style:translate-x-[-2.5rem] data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-dvh data-[side=right]:w-3/4 data-[side=right]:border-l data-[side=right]:data-ending-style:translate-x-[2.5rem] data-[side=right]:data-starting-style:translate-x-[2.5rem] data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:max-h-[85dvh] data-[side=top]:border-b data-[side=top]:data-ending-style:translate-y-[-2.5rem] data-[side=top]:data-starting-style:translate-y-[-2.5rem] data-[side=left]:sm:max-w-sm data-[side=right]:sm:max-w-sm",
          className
        )}
        render={(surface, state) => (
          <SheetSurface {...surface} pulls={pulls} open={state.open} backdrop={backdrop} />
        )}
        {...props}
      >
        {pulls && <SheetGrabber />}
        {children}
        {showCloseButton && (
          <SheetPrimitive.Close
            data-slot="sheet-close"
            render={
              <Button
                variant="ghost"
                className="absolute top-3 right-3"
                size="icon-sm"
              />
            }
          >
            <XIcon
            />
            <span className="sr-only">Close</span>
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Popup>
    </SheetPortal>
  )
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-0.5 p-4", className)}
      {...props}
    />
  )
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex flex-col gap-2 p-4", className)}
      {...props}
    />
  )
}

function SheetTitle({ className, ...props }: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn(
        "font-heading text-base font-medium text-foreground",
        className
      )}
      {...props}
    />
  )
}

function SheetDescription({
  className,
  ...props
}: SheetPrimitive.Description.Props) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Sheet,
  SheetActions,
  SheetGrabber,
  SheetSurface,
  useSheetActions,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
}
