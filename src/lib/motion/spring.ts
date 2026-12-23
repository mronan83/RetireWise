/**
 * Spring motion in Apple's terms (ADR-033).
 *
 * Apple describes a spring by two numbers a designer can reason about rather
 * than mass, stiffness and damping: `response`, roughly how quickly it gets
 * there in seconds, and `dampingRatio`, how much it overshoots (1 settles
 * without overshoot; below 1 bounces). Everything here starts from the value
 * and velocity on screen now, so any motion can be grabbed or re-aimed
 * mid-flight without a jump.
 */

export type SpringConfig = { response: number; dampingRatio: number };

/** Most UI: no overshoot. */
export const SETTLE: SpringConfig = { response: 0.35, dampingRatio: 1 };
/** After a flick, where momentum makes a little bounce feel right. */
export const FLICK: SpringConfig = { response: 0.3, dampingRatio: 0.8 };

/** One step of the spring: where it is and how fast after `dt` seconds. */
export function springStep(
  x: number,
  v: number,
  target: number,
  dt: number,
  { response, dampingRatio }: SpringConfig,
  substeps = 6
): { x: number; v: number } {
  const k = (2 * Math.PI / response) ** 2;
  const c = (4 * Math.PI * dampingRatio) / response;
  const h = dt / substeps;
  for (let i = 0; i < substeps; i++) {
    v += (-k * (x - target) - c * v) * h;
    x += v * h;
  }
  return { x, v };
}

/** At rest: close to the target and barely moving. */
export const settled = (x: number, v: number, target: number) => Math.abs(x - target) < 0.4 && Math.abs(v) < 4;

/**
 * Where a flick would come to rest, as scrolling decelerates: Apple's own
 * projection, with a deceleration rate of 0.998 per millisecond.
 */
export function project(velocity: number, decelerationRate = 0.998): number {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/** Resistance past an edge: follows less the further it goes, and never stops dead. */
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

/**
 * How much time one animation frame moves a spring on, in seconds.
 *
 * A frame is stamped with when it began, which can be earlier than the moment
 * the spring was started inside the frame before. Taken as it comes, that is
 * a step backward in time, which throws the spring forward and then back. So
 * a frame never counts for less than a 240th of a second, nor for more than
 * two ordinary frames after a stall.
 */
export function frameSeconds(now: number, last: number): number {
  return Math.min(0.034, Math.max(1 / 240, (now - last) / 1000));
}

export type Animation = { stop: () => { x: number; v: number } };

/**
 * Run a spring on animation frames until it settles. With Reduce Motion on it
 * jumps straight to the target: motion is a preference, never a requirement.
 */
export function animateSpring(opts: {
  from: number;
  to: number;
  velocity?: number;
  config?: SpringConfig;
  onUpdate: (x: number) => void;
  onDone?: () => void;
}): Animation {
  const config = opts.config ?? SETTLE;
  let x = opts.from;
  let v = opts.velocity ?? 0;
  const reduced =
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reduced) {
    opts.onUpdate(opts.to);
    opts.onDone?.();
    return { stop: () => ({ x: opts.to, v: 0 }) };
  }
  let last = performance.now();
  let frame = 0;
  const tick = (now: number) => {
    const step = springStep(x, v, opts.to, frameSeconds(now, last), config);
    last = now;
    x = step.x;
    v = step.v;
    if (settled(x, v, opts.to)) {
      opts.onUpdate(opts.to);
      opts.onDone?.();
      return;
    }
    opts.onUpdate(x);
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return {
    stop: () => {
      cancelAnimationFrame(frame);
      return { x, v };
    },
  };
}
