/**
 * Spring motion (ADR-033): it gets where it is going, overshoots only when
 * asked to, keeps its velocity when re-aimed, and projects a flick the way
 * Apple's sample code does.
 */
import { FLICK, SETTLE, project, rubberband, settled, springStep } from "../src/lib/motion/spring";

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

check("no velocity projects nowhere", project(0) === 0);
check("a 1,000 px/s flick projects about 500 px, as Apple's sample code does", Math.abs(project(1000) - 499) < 1, String(project(1000)));
check("rubber-banding never passes the drag", rubberband(200, 800) < 200 && rubberband(200, 800) > 0);
check("and resists more the further it goes", rubberband(400, 800) / 400 < rubberband(100, 800) / 100);

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
