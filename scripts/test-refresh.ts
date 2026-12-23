/**
 * Pull to refresh, as numbers. The gesture itself is driven in a browser by
 * e2e/refresh.spec.ts; this pins the curve and the threshold it relies on.
 */
import {
  PULL_DISTANCE,
  PULL_LIMIT,
  PULL_MAX_VELOCITY,
  PULL_THRESHOLD,
  pullProgress,
  pullState,
  releaseVelocity,
} from "../src/lib/utils/pull-to-refresh";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok || !detail ? "" : ` — ${detail}`}`);
  if (!ok) failures++;
}

check("no pull, nothing shown", pullState(0).offset === 0 && !pullState(0).ready);
check("an upward move is no pull", pullState(-50).offset === 0 && !pullState(-50).ready);

// The curve: rubber-banding, not a half-speed clamp.
const pulls = Array.from({ length: 200 }, (_, i) => i * 10);
const offsets = pulls.map((d) => pullState(d).offset);
check(
  "the indicator always moves down as the finger does",
  offsets.every((o, i) => i === 0 || o > offsets[i - 1])
);
const steps = offsets.slice(1).map((o, i) => o - offsets[i]);
check(
  "it resists more the further it is pulled",
  steps.every((s, i) => i === 0 || s < steps[i - 1])
);
check(
  "it never follows the finger at full speed",
  pulls.every((d, i) => i === 0 || offsets[i] < d),
  `first step ${steps[0]}`
);
check(
  "it starts at a little over half the finger's speed",
  pullState(1).offset > 0.5 && pullState(1).offset < 0.6,
  String(pullState(1).offset)
);
check(
  "it nears its limit and never reaches it, however far the finger goes",
  pullState(10_000).offset < PULL_LIMIT && pullState(10_000).offset > PULL_LIMIT * 0.9 && pullState(1e9).offset < PULL_LIMIT,
  String(pullState(10_000).offset)
);

// The threshold: decided by the finger's travel, exactly.
check("a short pull does not refresh", !pullState(PULL_DISTANCE - 1).ready && !pullState(PULL_DISTANCE - 0.001).ready);
check("a pull to the threshold refreshes on release", pullState(PULL_DISTANCE).ready && pullState(PULL_DISTANCE + 1).ready);
check("the indicator is at its threshold exactly when the finger is", pullState(PULL_DISTANCE).offset === PULL_THRESHOLD);
check(
  "progress fills as the threshold nears, and is full exactly there",
  pullState(PULL_DISTANCE / 2).progress > 0.5 &&
    pullState(PULL_DISTANCE / 2).progress < 1 &&
    pullState(PULL_DISTANCE - 1).progress < 1 &&
    pullState(PULL_DISTANCE).progress === 1 &&
    pullState(10_000).progress === 1
);
check("progress follows the indicator on its way home", pullProgress(PULL_THRESHOLD / 2) === 0.5 && pullProgress(-5) === 0);

// The release: the spring home starts at the speed the indicator had.
const at = (t: number, offset: number) => ({ t, offset });
check("a steady pull is released at its own speed", releaseVelocity([at(0, 0), at(50, 10), at(100, 20)], 100) === 200);
check("a flick back up is released moving up", releaseVelocity([at(0, 60), at(40, 40), at(80, 20)], 80) === -500);
check("a finger that stopped before lifting is released at rest", releaseVelocity([at(0, 0), at(50, 40)], 400) === 0);
check("only the last tenth of a second counts", releaseVelocity([at(0, 0), at(300, 90), at(350, 95), at(400, 100)], 400) === 100);
check("one sample, or none, is no speed", releaseVelocity([at(0, 5)], 0) === 0 && releaseVelocity([], 0) === 0);
check("a span too short to measure is no speed", releaseVelocity([at(0, 0), at(2, 80)], 2) === 0);
check(
  "an absurd speed is held to the limit",
  releaseVelocity([at(0, 0), at(20, 190)], 20) === PULL_MAX_VELOCITY && releaseVelocity([at(0, 190), at(20, 0)], 20) === -PULL_MAX_VELOCITY
);

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
