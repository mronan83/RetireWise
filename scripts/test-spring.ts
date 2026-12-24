/**
 * Spring motion (ADR-033): it gets where it is going, overshoots only when
 * asked to, keeps its velocity when re-aimed, and projects a flick the way
 * Apple's sample code does.
 *
 * And a sheet's gesture (ADR-038): when a touch is a pull, where the sheet is
 * drawn for it, how fast the finger left, and which way letting go sends it.
 */
import { FLICK, FRAME_WAIT_MS, SETTLE, frameSeconds, project, rubberband, settled, springAdvance, springStep } from "../src/lib/motion/spring";
import {
  DISMISS_FRACTION,
  DRAG_SLOP,
  PAGE_SCALE,
  RUBBER_SPAN,
  SHEET_DISMISS,
  SHEET_OPEN,
  dragVerdict,
  releaseVelocity,
  sheetOffset,
  sheetProgress,
  sheetRelease,
} from "../src/lib/motion/sheet";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok || !detail ? "" : ` — ${detail}`}`);
  if (!ok) failures++;
}

function run(from: number, to: number, config = SETTLE, v0 = 0, seconds = 2) {
  let x = from, v = v0, peak = from, t = 0, settledAt = -1;
  for (; t < seconds; t += 1 / 60) {
    ({ x, v } = springStep(x, v, to, 1 / 60, config));
    peak = Math.max(peak, x);
    if (settledAt < 0 && settled(x, v, to)) settledAt = t;
  }
  return { x, peak, settledAt };
}

/** The furthest below its target a spring gets on the way: a sheet above its resting place shows what is under it. */
function lowest(from: number, to: number, config = SETTLE, v0 = 0) {
  let x = from, v = v0, low = from;
  for (let t = 0; t < 2; t += 1 / 60) {
    ({ x, v } = springStep(x, v, to, 1 / 60, config));
    low = Math.min(low, x);
  }
  return low;
}

const calm = run(0, 100);
check("a critically damped spring arrives", Math.abs(calm.x - 100) < 0.5, String(calm.x));
check("without overshooting", calm.peak <= 100.5, String(calm.peak));
check("in about its response time, not seconds later", calm.settledAt > 0 && calm.settledAt < 1.2, String(calm.settledAt));
const bouncy = run(0, 100, FLICK);
check("a flick spring overshoots a little", bouncy.peak > 101 && bouncy.peak < 115, String(bouncy.peak));
check("and still settles", Math.abs(bouncy.x - 100) < 0.5);

// Re-aimed mid-flight: velocity carries through, so the motion has no corner.
let x = 0, v = 0;
for (let i = 0; i < 6; i++) ({ x, v } = springStep(x, v, 100, 1 / 60, SETTLE));
const before = v;
const after = springStep(x, v, -50, 1 / 240, SETTLE).v;
check("re-aiming keeps the velocity it had, rather than stopping dead", Math.sign(after) === Math.sign(before) && Math.abs(after) > Math.abs(before) * 0.5, `${before} -> ${after}`);
const thrown = run(0, 100, SETTLE, 2000);
check("a spring started with a fling's velocity still settles on target", Math.abs(thrown.x - 100) < 0.5);

// A frame stamped before the spring was started must not run it backward.
check("an ordinary frame counts for its own length", Math.abs(frameSeconds(1016.7, 1000) - 0.0167) < 1e-6);
check("a frame stamped earlier than the start still moves forward a little", frameSeconds(990, 1000) > 0 && frameSeconds(990, 1000) < 0.005);
check("a slow frame counts for all the time it took, so the spring keeps to the clock", Math.abs(frameSeconds(1500, 1000) - 0.5) < 1e-9);
check("a long stall counts for a second, by when any spring here has arrived", frameSeconds(60_000, 1000) === 1);

// However few frames are drawn, the spring is where the clock says.
function drawn(everySeconds: number, forSeconds: number, from = 600, config = SETTLE) {
  let s = { x: from, v: 0 }, at = -1, n = 0;
  for (let t = everySeconds; t <= forSeconds + 1e-9; t += everySeconds) {
    s = springAdvance(s.x, s.v, 0, everySeconds, config);
    n++;
    if (at < 0 && settled(s.x, s.v, 0)) at = t;
  }
  return { ...s, at, n };
}
const smooth = drawn(1 / 60, 0.5);
const twice = drawn(0.25, 0.5);
check("drawn four times a second, the spring is where sixty frames a second would have it", Math.abs(twice.x - smooth.x) < 0.01 && twice.n === 2, `${twice.x} against ${smooth.x}`);
const crawl = drawn(0.5, 2, 600, SHEET_OPEN);
check("a sheet drawn twice a second is at rest within a second and a half, not crawling", crawl.at > 0 && crawl.at <= 1.5, String(crawl.at));
const never = drawn(FRAME_WAIT_MS / 1000, 2, 600, SHEET_OPEN);
check("with no frames at all, stepped on its timer, it is at rest inside a second", never.at > 0 && never.at < 1, String(never.at));
check("and gone inside a second when it is leaving", (() => { let s = { x: 0, v: 0 }, t = 0; while (!settled(s.x, s.v, 600) && t < 3) { s = springAdvance(s.x, s.v, 600, FRAME_WAIT_MS / 1000, SHEET_DISMISS); t += FRAME_WAIT_MS / 1000; } return t; })() < 1);
check("a long step never overshoots what short steps would not", springAdvance(600, 0, 0, 1, SHEET_OPEN).x > -0.5);
check("no time is no movement", springAdvance(600, -50, 0, 0, SETTLE).x === 600);
let early = springStep(600, 0, 0, frameSeconds(940, 1000), SETTLE);
const first = early.x;
early = springStep(early.x, early.v, 0, frameSeconds(956.7, 940), SETTLE);
check("so a spring whose first frame is stamped early neither lunges nor steps back", first <= 600 && first > 590 && early.x <= first && early.v <= 0, `${first} then ${early.x}`);

check("no velocity projects nowhere", project(0) === 0);
check("a 1,000 px/s flick projects about 500 px, as Apple's sample code does", Math.abs(project(1000) - 499) < 1, String(project(1000)));
check("rubber-banding never passes the drag", rubberband(200, 800) < 200 && rubberband(200, 800) > 0);
check("and resists more the further it goes", rubberband(400, 800) / 400 < rubberband(100, 800) / 100);

// A sheet 600px tall, as a form is on a phone.
const H = 600;
const touch = (over: Partial<Parameters<typeof dragVerdict>[0]>) => dragVerdict({ handle: false, dx: 0, dy: 0, scrolled: false, ...over });
check("a touch that has barely moved is not yet anything", touch({ dy: DRAG_SLOP - 1 }) === "wait" && touch({ handle: true, dy: -(DRAG_SLOP - 1) }) === "wait");
check("the slop is under the 10px at which a phone starts to scroll", DRAG_SLOP < 10);
check("down from the top of the body pulls the sheet", touch({ dy: 20 }) === "drag");
check("up in the body is a scroll", touch({ dy: -20 }) === "leave");
check("down in a body that has been scrolled is a scroll", touch({ dy: 20, scrolled: true }) === "leave");
check("the grabber and header pull whichever way, scrolled or not", touch({ handle: true, dy: 20, scrolled: true }) === "drag" && touch({ handle: true, dy: -20 }) === "drag");
check("sideways is never a pull, even on the header", touch({ dx: 30, dy: 12 }) === "leave" && touch({ handle: true, dx: -30, dy: 12 }) === "leave");

check("pulled down, the sheet is exactly under the finger", sheetOffset(0) === 0 && sheetOffset(137) === 137);
check("pulled up, it follows less than the finger", sheetOffset(-100) < 0 && sheetOffset(-100) > -100, String(sheetOffset(-100)));
check("and never further than its span, however far the finger goes", sheetOffset(-5000) > -RUBBER_SPAN, String(sheetOffset(-5000)));
check("with Reduce Motion on it does not move up at all, and still follows down", sheetOffset(-100, true) === 0 && sheetOffset(80, true) === 80);

check("at rest the sheet is fully open, and its own height away it is gone", sheetProgress(0, H) === 1 && sheetProgress(H, H) === 0);
check("half way is half", sheetProgress(H / 2, H) === 0.5);
check("above rest or beyond away it stays within bounds", sheetProgress(-80, H) === 1 && sheetProgress(H * 2, H) === 0);
check("a sheet not yet measured counts as open, not as nothing", sheetProgress(0, 0) === 1);
check("the page behind stands back a little, not half way", PAGE_SCALE > 0.9 && PAGE_SCALE < 1);

const moving = (px: number, every: number, n: number) => Array.from({ length: n }, (_, i) => ({ t: i * every, y: i * px }));
const steady = moving(10, 10, 10); // 10px every 10ms
check("a finger moving 1,000 px/s leaves at 1,000 px/s", Math.abs(releaseVelocity(steady, 90) - 1000) < 1, String(releaseVelocity(steady, 90)));
check("upward is negative", releaseVelocity(moving(-10, 10, 10), 90) < -900);
check("a finger that stopped before lifting leaves at nothing", releaseVelocity(steady, 90 + 150) === 0);
check("one sample is no speed", releaseVelocity([{ t: 0, y: 0 }], 0) === 0 && releaseVelocity([], 0) === 0);
const slowed = [...moving(20, 10, 10), { t: 190, y: 182 }, { t: 290, y: 184 }];
check("only the last tenth of a second counts, not the dash before it", releaseVelocity(slowed, 290) < 50, String(releaseVelocity(slowed, 290)));
const sparse = [{ t: 0, y: 0 }, { t: 200, y: 100 }];
check("two samples far apart still give a speed", Math.abs(releaseVelocity(sparse, 200) - 500) < 1);

const threshold = H * DISMISS_FRACTION;
check("put down short of the threshold, it comes back", sheetRelease(threshold - 1, 0, H) === "return");
check("put down past it, it goes", sheetRelease(threshold + 1, 0, H) === "dismiss");
check("a quick flick from a short pull dismisses", sheetRelease(40, 1000, H) === "dismiss");
check("a slow drift from a short pull does not", sheetRelease(40, 100, H) === "return");
check("a long pull flicked back up comes back", sheetRelease(H * 0.7, -800, H) === "return");
check("an upward flick from rest never dismisses", sheetRelease(0, -3000, H) === "return");
check("a sheet with no height is left alone", sheetRelease(50, 2000, 0) === "return");

const rise = run(H, 0, SHEET_OPEN);
check("the sheet rises without overshooting its resting place", rise.x > -0.5 && Math.abs(rise.x) < 0.5 && lowest(H, 0, SHEET_OPEN) > -0.5, String(lowest(H, 0, SHEET_OPEN)));
check("and is at rest well inside the two seconds the capability check allows", rise.settledAt > 0 && rise.settledAt < 1, String(rise.settledAt));
const sent = run(0, H, SHEET_DISMISS, 1500);
check("flicked away it is gone inside a second too", sent.settledAt > 0 && sent.settledAt < 1, String(sent.settledAt));
check("thrown back at speed from a pull, it does not leave the bottom edge by more than a hair", lowest(200, 0, SHEET_OPEN, -1500) > -2, String(lowest(200, 0, SHEET_OPEN, -1500)));

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
