/**
 * Every control on the Projections page changes the answer, or the page can
 * say why it does not.
 *
 * In December 2026 the owner changed one control after another and nothing
 * moved. Two settings had frozen the rest: a glide path replaced the market
 * scenario's return, and a yearly withdrawal limit held every method,
 * spending level and claiming age to the same withdrawal. The page said
 * "Lasts to 100" in green about a plan that paid for half the spending.
 */
import { runDetailedProjection, MARKET_SCENARIOS } from "../src/lib/utils/projection-scenarios";
import { runProjectionMonteCarlo } from "../src/lib/projections/monte-carlo";
import {
  controlsFromSaved,
  projectionInputs,
  type ProjectionHousehold,
  type SavedProjectionControls,
} from "../src/lib/projections/settings";
import { savingsRunOutAge, spendingCoverage, withdrawalLimitEffect } from "../src/lib/projections/coverage";
import { createControlSaver } from "../src/lib/projections/save-controls";
import { getGlidePathParams } from "../src/lib/utils/glide-path";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok || !detail ? "" : ` — ${detail}`}`);
  if (!ok) failures++;
}

const household: ProjectionHousehold = {
  accounts: [
    {
      name: "401k", owner: "self", type: "401k", taxTreatment: "tax_deferred", value: 1_000_000,
      isActivelyContributing: true, annualContribution: 20_000, annualEscalation: 0, maxAnnualContribution: 0,
      contributionMethod: "fixed_amount", contributionPct: 0, employerMatchRate: 0, employerMatchMaxPct: 0,
      salary: 150_000, salaryGrowth: null,
    },
  ],
  currentAge: 50, retirementAge: 65, spouseAge: 50, selfSSAtFRA: 3_000, spouseSSAtFRA: 2_000,
  selfFRA: 67, spouseFRA: 67, monthlyExpenses: 15_000, annualContributions: 20_000,
};

function plan(saved: Partial<SavedProjectionControls>) {
  const inputs = projectionInputs(household, controlsFromSaved(household, saved));
  const projection = runDetailedProjection(inputs.params);
  return {
    inputs,
    projection,
    coverage: spendingCoverage(projection, inputs.yearsToRetirement),
    limit: withdrawalLimitEffect(inputs.params, projection),
    runsOut: savingsRunOutAge(projection, inputs.yearsToRetirement),
  };
}
type Plan = ReturnType<typeof plan>;
const at = (p: Plan, age: number) => p.projection.totalValues[age - household.currentAge - 1];
const last = (p: Plan) => p.projection.totalValues[p.projection.totalValues.length - 1];
/** The figures the page keeps on screen. */
const shown = (p: Plan) => [at(p, 65), last(p), p.coverage.coveredPct, p.runsOut].join(" / ");

const glide = { glidePathEnabled: true };
const limited = { ...glide, withdrawalRate: 5, maxWithdrawalAmount: 150_000 };

async function main() {
  // ---- the market scenario, with a glide path on ----------------------------
  const byReturn = MARKET_SCENARIOS.map((s) => ({ s, v: at(plan({ ...glide, marketScenario: s.id }), 65) })).sort(
    (a, b) => a.s.returnPct - b.s.returnPct
  );
  check(
    "with a glide path on, a better market means more at retirement, for every scenario",
    byReturn.every((r, i) => i === 0 || r.v > byReturn[i - 1].v),
    byReturn.map((r) => `${r.s.id} ${r.v}`).join(", ")
  );

  const moderate = plan({ ...glide, marketScenario: "moderate" }).inputs.params;
  const unscaled = runDetailedProjection({ ...moderate, glidePath: { ...moderate.glidePath!, market: undefined } });
  check(
    "the moderate scenario leaves the glide path's own returns as they were",
    at(plan({ ...glide, marketScenario: "moderate" }), 65) === unscaled.totalValues[14]
  );

  const poor = plan({ ...glide, marketScenario: "lost_decade" }).inputs.glidePath!;
  const scaled = getGlidePathParams(51, poor);
  const bare = getGlidePathParams(51, { ...poor, market: undefined });
  check(
    "the scenario scales the return and leaves the mix alone",
    Math.abs(scaled.returnPct - bare.returnPct * (2 / 7)) < 1e-9 && scaled.stockPct === bare.stockPct
  );

  const odds = (id: string) => {
    const i = plan({ ...glide, monthlySpending: 9_000, marketScenario: id }).inputs;
    return runProjectionMonteCarlo(i.params, { volatilityPct: i.volatilityPct, simulations: 200 }).successRate;
  };
  const [bull, normal, lost] = [odds("bull_market"), odds("moderate"), odds("lost_decade")];
  check("the odds follow the scenario with a glide path on", bull > normal && normal > lost, `${bull} / ${normal} / ${lost}`);

  // ---- a withdrawal limit ----------------------------------------------------
  const held = plan(limited);
  const free = plan({ ...glide, withdrawalRate: 5 });
  check("a limit that holds withdrawals down is reported", held.limit?.limit === 150_000);
  check(
    "with the age savings would run out at without it",
    free.runsOut !== null && held.limit?.runsOutAgeWithout === free.runsOut
  );
  check(
    "a limit too high to matter is not",
    plan({ ...glide, monthlySpending: 5_000, maxWithdrawalAmount: 5_000_000 }).limit === null
  );
  check("no limit, no report", free.limit === null);

  // ---- lasting is not covering -----------------------------------------------
  check(
    "a plan can last and still not pay for the spending",
    held.runsOut === null && held.coverage.coveredPct < 100,
    `${held.runsOut}, ${held.coverage.coveredPct}%`
  );
  check("it falls short from the first year of retirement", held.coverage.firstShortAge === 66);
  const easy = plan({ marketScenario: "historical_avg", monthlySpending: 4_000 });
  check(
    "a plan that pays for everything covers exactly 100%",
    easy.runsOut === null && easy.coverage.coveredPct === 100 && easy.coverage.firstShortAge === null
  );
  const broke = plan({ marketScenario: "conservative" });
  check("money that runs out covers less than everything", broke.runsOut !== null && broke.coverage.coveredPct < 100);

  // ---- every control moves something the page shows ---------------------------
  const changes: [string, Partial<SavedProjectionControls>][] = [
    ["market scenario", { marketScenario: "bull_market" }],
    ["your claiming age", { ssClaimAgeSelf: 70 }],
    ["spouse's claiming age", { ssClaimAgeSpouse: 70 }],
    ["spending", { monthlySpending: 12_000 }],
    ["withdrawal limit", { maxWithdrawalAmount: 100_000 }],
    ["years in retirement", { retirementYears: 25 }],
    ["withdrawal method", { withdrawalMethod: "rate" }],
  ];
  const settings: [string, Partial<SavedProjectionControls>][] = [
    ["glide path and limit on", limited],
    ["neither on", { withdrawalRate: 5 }],
  ];
  for (const [name, base] of settings) {
    const before = shown(plan(base));
    for (const [control, change] of changes) {
      const after = shown(plan({ ...base, ...change }));
      check(`${name}: changing ${control} changes a figure on screen`, after !== before, before);
    }
  }

  // ---- saving ------------------------------------------------------------------
  const sent: Record<string, unknown>[] = [];
  const saver = createControlSaver((c) => sent.push(c), 20);
  saver.save({ monthlySpending: 9_000 });
  saver.save({ marketScenario: "conservative" });
  saver.save({ monthlySpending: 9_500 });
  check("nothing is sent while changes are still coming", sent.length === 0);
  await new Promise((r) => setTimeout(r, 60));
  check(
    "changes made together are saved together, the last of each",
    sent.length === 1 && sent[0].monthlySpending === 9_500 && sent[0].marketScenario === "conservative",
    JSON.stringify(sent)
  );
  saver.save({ retirementYears: 30 });
  saver.flush();
  await new Promise((r) => setTimeout(r, 40));
  check("leaving the page sends what is waiting, once", sent.length === 2 && sent[1].retirementYears === 30);

  if (failures) {
    console.error(`\n${failures} failed`);
    process.exit(1);
  }
  console.log("\nAll projection control checks passed");
}

main();
