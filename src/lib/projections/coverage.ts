import {
  runDetailedProjection,
  type DetailedProjection,
  type DetailedProjectionParams,
} from "@/lib/utils/projection-scenarios";

/**
 * Whether a plan that lasts also pays for the spending it was asked to.
 *
 * "Savings last to 100" is true of any plan that spends too little to run
 * out. With a yearly withdrawal limit, or a fixed rate, a plan can fund half
 * the spending entered and still last, and the page called that a success.
 */

export type SpendingCoverage = {
  /** Share of all retirement spending the plan pays for, 0 to 100. Rounded down, so 100 means all of it. */
  coveredPct: number;
  /** The first age at which income falls short of spending, or null if it never does. */
  firstShortAge: number | null;
};

/** What Social Security and savings pay for, after tax, against the spending entered. */
export function spendingCoverage(projection: DetailedProjection, yearsToRetirement: number): SpendingCoverage {
  let planned = 0;
  let paid = 0;
  let firstShortAge: number | null = null;
  for (let y = yearsToRetirement; y < projection.years.length; y++) {
    const spending = projection.spendingNominal[y];
    const income =
      projection.ssIncomeNominal[y] + projection.withdrawals[y] - projection.taxes[y] - projection.reinvested[y];
    planned += spending;
    // Within half a percent is covered: the engine rounds each account to a dollar.
    const short = income < spending * 0.995;
    paid += short ? Math.max(0, income) : spending;
    if (short && firstShortAge === null) firstShortAge = projection.ages[y];
  }
  return { coveredPct: planned > 0 ? Math.floor((paid / planned) * 100) : 100, firstShortAge };
}

/** The age at which savings reach zero in retirement, or null if they never do. */
export function savingsRunOutAge(projection: DetailedProjection, yearsToRetirement: number): number | null {
  for (let y = yearsToRetirement; y < projection.totalValues.length; y++) {
    if (projection.totalValues[y] <= 0) return projection.ages[y];
  }
  return null;
}

export type WithdrawalLimitEffect = {
  limit: number;
  /** The age savings would run out at without the limit, or null if they would last. */
  runsOutAgeWithout: number | null;
};

/**
 * The yearly withdrawal limit, when it is what decides the plan: some year
 * would have withdrawn more without it. Null when there is none, or it is too
 * high to matter.
 */
export function withdrawalLimitEffect(
  params: DetailedProjectionParams,
  projection: DetailedProjection
): WithdrawalLimitEffect | null {
  const limit = params.maxAnnualWithdrawal;
  if (!limit || limit <= 0) return null;
  const without = runDetailedProjection({ ...params, maxAnnualWithdrawal: undefined });
  if (!without.withdrawals.some((w, y) => w > projection.withdrawals[y] + 1)) return null;
  return { limit, runsOutAgeWithout: savingsRunOutAge(without, params.yearsToRetirement) };
}
