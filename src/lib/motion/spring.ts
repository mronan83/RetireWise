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
 * How much time has passed for a spring between one step and the next, in
 * seconds: the time the clock says, so a spring arrives when it should
 * however few frames the device manages. Two bounds. A frame can be stamped
 * earlier than the moment the spring was started, and a step backward in time
 * throws a spring forward and then back, so a step never counts for less than
 * a 240th of a second. And nothing is gained by following a spring through
 * more than a second it did not draw: by then it has arrived.
 */
export function frameSeconds(now: number, last: number): number {
  return Math.min(1, Math.max(1 / 240, (now - last) / 1000));
}

/**
 * Move a spring on by `seconds`, however long that is. One long step is taken
 * as the ordinary frames it stands for, so a spring drawn twice a second is,
 * each time it is drawn, where one drawn sixty times a second would be.
 */
export function springAdvance(
  x: number,
  v: number,
  target: number,
  seconds: number,
  config: SpringConfig
): { x: number; v: number } {
  for (let left = seconds; left > 1e-9; left -= 1 / 60) {
    ({ x, v } = springStep(x, v, target, Math.min(left, 1 / 60), config));
  }
  return { x, v };
}

/** With no frame for this long, a spring steps on a timer instead. */
export const FRAME_WAIT_MS = 100;

export type Animation = { stop: () => { x: number; v: number } };

/**
 * Run a spring until it settles, drawing it on animation frames. With Reduce Motion on it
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
  // Stepped by animation frames, and by a timer when no frame comes: a
  // browser that is not drawing (a slow device, a hidden tab) must still get
  // the spring to its target, because things wait on it arriving. Each step
  // is as long as the clock says, read from the clock itself.
  let last = performance.now();
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Once stopped or arrived it never moves again, whatever was still queued.
  let over = false;
  const halt = () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  };
  const tick = () => {
    if (over) return;
    halt();
    const now = performance.now();
    const step = springAdvance(x, v, opts.to, frameSeconds(now, last), config);
    last = now;
    x = step.x;
    v = step.v;
    if (settled(x, v, opts.to)) {
      over = true;
      opts.onUpdate(opts.to);
      opts.onDone?.();
      return;
    }
    opts.onUpdate(x);
    if (!over) wait();
  };
  const wait = () => {
    frame = requestAnimationFrame(tick);
    timer = setTimeout(tick, FRAME_WAIT_MS);
  };
  wait();
  return {
    stop: () => {
      over = true;
      halt();
      return { x, v };
    },
  };
}
