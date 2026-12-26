/**
 * Savings and investment growth.
 *
 * Convention: a stated return is the effective annual return, so ₹100 at 12% is exactly ₹112 after a year. The
 * monthly rate is therefore (1+R)^(1/12) − 1, and it is used for lump sums and monthly deposits alike. Many online
 * SIP calculators use R/12 instead, which quietly turns 12% into 12.68% and overstates the result.
 * Deposits are made at the start of each month.
 */
export const monthlyRate = (annualPercent: number) => Math.pow(1 + annualPercent / 100, 1 / 12) - 1;

export const futureValue = (amount: number, annualPercent: number, months: number) =>
  amount * Math.pow(1 + annualPercent / 100, months / 12);

/** Interest compounded a fixed number of times a year: A = P(1 + r/n)^(nt). Fixed deposits in India usually use n = 4. */
export const compound = (principal: number, annualPercent: number, years: number, timesPerYear: number) =>
  principal * Math.pow(1 + annualPercent / 100 / timesPerYear, timesPerYear * years);

/** Future value of equal monthly deposits. */
export function sipValue(monthly: number, annualPercent: number, months: number) {
  const r = monthlyRate(annualPercent);
  if (Math.abs(r) < 1e-12) return monthly * months;
  return monthly * ((Math.pow(1 + r, months) - 1) / r) * (1 + r);
}

/** Monthly deposit needed to reach a target, given what is already saved. */
export function monthlyForTarget(target: number, saved: number, annualPercent: number, months: number) {
  const gap = target - futureValue(saved, annualPercent, months);
  if (gap <= 0) return 0;
  if (months <= 0) return Infinity;
  return gap / sipValue(1, annualPercent, months);
}

/** Whole months until a target is reached with a fixed deposit, or null if it is not reached within 100 years. */
export function monthsToTarget(target: number, saved: number, annualPercent: number, monthly: number): number | null {
  const r = monthlyRate(annualPercent);
  let value = saved;
  for (let m = 0; m <= 1200; m++) {
    if (value >= target - 0.005) return m;
    value = (value + monthly) * (1 + r);
  }
  return null;
}

export interface GrowthPoint {
  year: number;
  invested: number;
  value: number;
}

/** Year-by-year projection with an optional yearly increase in the deposit. */
export function project(o: { initial: number; monthly: number; annualPercent: number; years: number; stepUpPercent?: number }) {
  const r = monthlyRate(o.annualPercent);
  let value = o.initial;
  let invested = o.initial;
  let deposit = o.monthly;
  const points: GrowthPoint[] = [{ year: 0, invested, value }];
  for (let y = 1; y <= o.years; y++) {
    for (let m = 0; m < 12; m++) {
      value = (value + deposit) * (1 + r);
      invested += deposit;
    }
    deposit *= 1 + (o.stepUpPercent ?? 0) / 100;
    points.push({ year: y, invested, value });
  }
  return { points, value, invested, gain: value - invested };
}

/** What a future amount is worth in today's money. */
export const inToday = (amount: number, inflationPercent: number, years: number) =>
  amount / Math.pow(1 + inflationPercent / 100, years);

export interface RetirementInput {
  age: number;
  retireAge: number;
  lifeExpectancy: number;
  monthlyExpenses: number; // in today's money
  saved: number;
  monthlyInvestment: number;
  returnBefore: number; // percent a year until retirement
  returnAfter: number; // percent a year during retirement
  inflation: number;
}

/**
 * Corpus = present value, at retirement, of expenses that rise with inflation until life expectancy. This replaces
 * the "25 times expenses" shortcut, which comes from US market history and ignores how long the money must last.
 */
export function retirement(i: RetirementInput) {
  const yearsToGo = Math.max(0, i.retireAge - i.age);
  const yearsRetired = Math.max(0, i.lifeExpectancy - i.retireAge);
  const firstMonth = i.monthlyExpenses * Math.pow(1 + i.inflation / 100, yearsToGo);
  const real = (1 + monthlyRate(i.returnAfter)) / (1 + monthlyRate(i.inflation)) - 1;
  const n = yearsRetired * 12;
  const corpusNeeded =
    Math.abs(real) < 1e-12 ? firstMonth * n : firstMonth * ((1 - Math.pow(1 + real, -n)) / real) * (1 + real);
  const plan = project({ initial: i.saved, monthly: i.monthlyInvestment, annualPercent: i.returnBefore, years: yearsToGo });
  const needed = monthlyForTarget(corpusNeeded, i.saved, i.returnBefore, yearsToGo * 12);

  // Draw the projected corpus down to find the age at which it runs out.
  let balance = plan.value;
  let spend = firstMonth;
  const rAfter = monthlyRate(i.returnAfter);
  const rInf = monthlyRate(i.inflation);
  const drawdown: { age: number; value: number }[] = [{ age: i.retireAge, value: balance }];
  let runsOutAt: number | null = null;
  for (let m = 1; m <= n; m++) {
    balance = (balance - spend) * (1 + rAfter);
    spend *= 1 + rInf;
    if (balance < -0.01 && runsOutAt === null) {
      runsOutAt = i.retireAge + Math.floor((m - 1) / 12);
    }
    if (m % 12 === 0) drawdown.push({ age: i.retireAge + m / 12, value: Math.max(0, balance) });
    if (runsOutAt !== null) balance = 0;
  }
  return {
    yearsToGo,
    monthlyExpensesAtRetirement: firstMonth,
    corpusNeeded,
    projectedCorpus: plan.value,
    shortfall: Math.max(0, corpusNeeded - plan.value),
    monthlyNeeded: Number.isFinite(needed) ? needed : null,
    runsOutAt,
    path: [...plan.points.map((p) => ({ age: i.age + p.year, value: p.value })), ...drawdown.slice(1)],
  };
}
