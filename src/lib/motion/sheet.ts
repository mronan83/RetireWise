/**
 * A bottom sheet's gesture, as numbers (ADR-038).
 *
 * On a phone a dialog is a sheet that follows the finger. Everything that
 * decides what it does is here, away from the DOM, so it can be checked
 * without a browser: when a touch becomes a drag, where the sheet is drawn
 * for a finger that far, how fast the finger was going when it let go, and
 * whether letting go there dismisses the sheet or sends it back.
 *
 * Offsets are pixels below the sheet's resting place: 0 is open, the sheet's
 * own height is fully away, and a negative offset is above rest.
 */
import { project, rubberband, type SpringConfig } from "./spring";

/** Rising into place, and coming back after a pull that did not dismiss: no overshoot, which would lift the sheet off the bottom edge. */
export const SHEET_OPEN: SpringConfig = { response: 0.4, dampingRatio: 1 };
/** Going away, a little quicker than it came. */
export const SHEET_DISMISS: SpringConfig = { response: 0.35, dampingRatio: 1 };

/** The page behind an open sheet is drawn at this size. */
export const PAGE_SCALE = 0.94;
/** Let go with the sheet headed past this share of its height and it goes away. */
export const DISMISS_FRACTION = 0.4;
/** A finger wobbles this far before it means a direction. Under the 10px at which a phone starts to scroll. */
export const DRAG_SLOP = 6;
/** Pulled up past rest, the sheet never travels further than this. */
export const RUBBER_SPAN = 240;

/**
 * Whether a touch that has moved (dx, dy) is a pull on the sheet.
 *
 * The grabber and the header always pull. The body pulls only downward, and
 * only when nothing under the finger has been scrolled: otherwise the move is
 * a scroll, and the sheet leaves it alone.
 */
export function dragVerdict(touch: { handle: boolean; dx: number; dy: number; scrolled: boolean }): "wait" | "drag" | "leave" {
  const { handle, dx, dy, scrolled } = touch;
  if (Math.abs(dx) < DRAG_SLOP && Math.abs(dy) < DRAG_SLOP) return "wait";
  if (Math.abs(dx) > Math.abs(dy)) return "leave";
  if (handle) return "drag";
  return dy > 0 && !scrolled ? "drag" : "leave";
}

/**
 * Where the sheet is drawn for a finger `pull` pixels below rest. Downward it
 * follows exactly. Upward it resists, as a scroll view does past its edge;
 * with Reduce Motion on it does not move up at all.
 */
export function sheetOffset(pull: number, reduced = false): number {
  if (pull >= 0) return pull;
  return reduced ? 0 : rubberband(pull, RUBBER_SPAN);
}

/** How open the sheet is: 1 at rest, 0 once it is its own height away. Drives the dimming and the page behind. */
export function sheetProgress(offset: number, height: number): number {
  if (height <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - offset / height));
}

/**
 * The finger's speed as it let go, in pixels a second, downward positive:
 * measured over its last tenth of a second, and nothing if it had stopped
 * before lifting, which is how a person puts a sheet down where it is.
 */
export function releaseVelocity(samples: { t: number; y: number }[], now: number): number {
  const last = samples[samples.length - 1];
  if (!last || samples.length < 2 || now - last.t > 80) return 0;
  let first = samples[samples.length - 2];
  for (let i = samples.length - 2; i >= 0 && last.t - samples[i].t <= 100; i--) first = samples[i];
  const dt = last.t - first.t;
  return dt > 0 ? ((last.y - first.y) / dt) * 1000 : 0;
}

/**
 * What letting go does. The flick is projected to where it would come to
 * rest, as scrolling is, and the sheet goes whichever way that lands: so a
 * short quick flick dismisses, and a long pull flicked back up does not.
 */
export function sheetRelease(offset: number, velocity: number, height: number): "dismiss" | "return" {
  if (height <= 0) return "return";
  return offset + project(velocity) > height * DISMISS_FRACTION ? "dismiss" : "return";
}
