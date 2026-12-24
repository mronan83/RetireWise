/**
 * The pull-to-refresh gesture, as numbers.
 *
 * Installed on a phone's home screen, RetireWise runs without browser
 * chrome: no reload button and no native pull-to-refresh, so a figure on
 * screen stayed as it was until the app was closed and opened again.
 */
import { rubberband } from "../motion/spring";

/** How far, in pixels, a finger must travel down before letting go refreshes. */
export const PULL_DISTANCE = 144;
/** The distance the indicator approaches and never reaches, however far the finger goes. */
export const PULL_LIMIT = 200;
/** Where the indicator sits when the finger has travelled PULL_DISTANCE. */
export const PULL_THRESHOLD = rubberband(PULL_DISTANCE, PULL_LIMIT);
/** The fastest release, in pixels a second, that is carried into the spring. */
export const PULL_MAX_VELOCITY = 3000;

/**
 * Where the indicator sits for a finger moved `distance` pixels down, and
 * whether letting go now would refresh. The indicator rubber-bands as iOS
 * does past an edge (ADR-033): it follows the finger at a little over half
 * speed to begin with and less the further it goes, and never stops dead.
 * Whether a release refreshes is decided by the finger's travel, exactly.
 */
export function pullState(distance: number): { offset: number; progress: number; ready: boolean } {
  const travelled = Math.max(0, distance);
  const offset = rubberband(travelled, PULL_LIMIT);
  return { offset, progress: pullProgress(offset), ready: travelled >= PULL_DISTANCE };
}

/** How far round the indicator's arrow has turned for where it sits: 0 to 1. */
export function pullProgress(offset: number): number {
  return Math.min(1, Math.max(0, offset) / PULL_THRESHOLD);
}

export type PullSample = { t: number; offset: number };

/**
 * How fast the indicator was moving when the finger let go, in pixels a
 * second (down is positive), so the spring home continues the finger's
 * motion instead of starting from rest. Measured over the last tenth of a
 * second of the pull: a finger that stopped before lifting gives 0, and so
 * does a span too short to measure.
 */
export function releaseVelocity(samples: PullSample[], now: number): number {
  const recent = samples.filter((s) => now - s.t <= 100);
  if (recent.length < 2) return 0;
  const first = recent[0];
  const last = recent[recent.length - 1];
  const seconds = (last.t - first.t) / 1000;
  if (seconds < 0.01) return 0;
  const v = (last.offset - first.offset) / seconds;
  return Math.max(-PULL_MAX_VELOCITY, Math.min(PULL_MAX_VELOCITY, v));
}
