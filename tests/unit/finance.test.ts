import { describe, expect, it } from "vitest";
import { payoff } from "@/lib/finance/debts";
import { compound, futureValue, inToday, monthlyForTarget, monthsToTarget, project, retirement, sipValue } from "@/lib/finance/growth";
import { healthScore, type HealthInput } from "@/lib/finance/health";
import { amortise, emi, prepaymentEffect } from "@/lib/finance/loan";
import { median, percentChange, projectMonth, unusual } from "@/lib/finance/stats";
import { compareRegimes, hraExemption, taxOn, type TaxInput } from "@/lib/finance/tax";

describe("loans", () => {
  // Published reference values for reducing-balance loans.
  it.each([
    [1_000_000, 10, 120, 13_215.07],
    [5_000_000, 8.5, 240, 43_391.16],
    [100_000, 12, 12, 8_884.88],
  ])("EMI on ₹%d at %d%% for %d months is ₹%d", (principal, annualRate, months, expected) => {
    expect(emi({ principal, annualRate, months })).toBeCloseTo(expected, 2);
  });
  it("handles an interest-free loan", () => expect(emi({ principal: 12_000, annualRate: 0, months: 12 })).toBe(1_000));
  it("schedule repays exactly the principal, and interest matches n × EMI − P", () => {
    const loan = { principal: 750_000, annualRate: 9.25, months: 84 };
    const a = amortise(loan);
    expect(a.months).toBe(84);
    expect(a.years.reduce((s, y) => s + y.principal, 0)).toBeCloseTo(750_000, 2);
    expect(a.totalInterest).toBeCloseTo(emi(loan) * 84 - 750_000, 2);
    expect(a.years.at(-1)!.balance).toBeCloseTo(0, 2);
  });
  it("prepaying shortens the loan and saves interest", () => {
    const p = prepaymentEffect({ principal: 5_000_000, annualRate: 8.5, months: 240 }, 5_000);
    // n = ln(E / (E − P·r)) / ln(1 + r) with E = EMI + 5,000
    const r = 8.5 / 1200, E = 43_391.16 + 5_000;
    expect(p.faster.months).toBe(Math.ceil(Math.log(E / (E - 5_000_000 * r)) / Math.log(1 + r)));
    expect(p.interestSaved).toBeGreaterThan(1_000_000);
  });
});

describe("growth", () => {
  it("compounds quarterly like a bank deposit", () => expect(compound(100_000, 7, 5, 4)).toBeCloseTo(141_477.82, 2));
  it("treats a stated return as the effective yearly return", () => expect(futureValue(100, 12, 12)).toBeCloseTo(112, 10));
  it("closed-form SIP equals a month-by-month run", () => {
    let v = 0;
    for (let i = 0; i < 180; i++) v = (v + 5_000) * Math.pow(1.11, 1 / 12);
    expect(sipValue(5_000, 11, 180)).toBeCloseTo(v, 4);
  });
  it("12 deposits at 0% just add up", () => expect(sipValue(1_000, 0, 12)).toBe(12_000));
  it("the deposit found for a target reaches exactly that target (the original app missed by ₹5.3 lakh)", () => {
    const monthly = monthlyForTarget(57_728_438, 500_000, 12, 240);
    expect(project({ initial: 500_000, monthly, annualPercent: 12, years: 20 }).value).toBeCloseTo(57_728_438, 0);
  });
  it("counts months to a target", () => {
    expect(monthsToTarget(12_000, 0, 0, 1_000)).toBe(12);
    expect(monthsToTarget(12_000, 12_000, 0, 0)).toBe(0);
    expect(monthsToTarget(12_000, 0, 0, 0)).toBeNull();
  });
  it("steps up the deposit once a year", () => expect(project({ initial: 0, monthly: 1_000, annualPercent: 0, years: 2, stepUpPercent: 10 }).invested).toBeCloseTo(25_200, 6));
  it("₹179.08 in ten years is ₹100 today at 6%", () => expect(inToday(179.08, 6, 10)).toBeCloseTo(100, 1));
});

describe("retirement", () => {
  const base = { age: 30, retireAge: 60, lifeExpectancy: 85, monthlyExpenses: 50_000, saved: 500_000, monthlyInvestment: 0, returnBefore: 10, returnAfter: 7, inflation: 6 };
  it("the corpus lasts to the final month when the plan is followed", () => {
    const need = retirement(base).monthlyNeeded!;
    const r = retirement({ ...base, monthlyInvestment: need });
    expect(r.projectedCorpus).toBeCloseTo(r.corpusNeeded, 0);
    expect(r.runsOutAt).toBeNull();
    expect(r.path.at(-1)!.value / r.corpusNeeded).toBeLessThan(0.001);
    expect(retirement({ ...base, monthlyInvestment: need * 0.9 }).runsOutAt).toBeLessThan(85);
  });
  it("equals plain multiplication when returns match inflation", () => {
    const r = retirement({ ...base, retireAge: 30, returnAfter: 6 });
    expect(r.corpusNeeded).toBeCloseTo(50_000 * 12 * 55, 0);
  });
  it("stays finite when retiring now (the original app returned Infinity)", () => {
    const r = retirement({ ...base, retireAge: 30 });
    expect(r.monthlyNeeded).toBeNull();
    expect(Number.isFinite(r.corpusNeeded)).toBe(true);
  });
});

const salary = (gross: number, more: Partial<TaxInput> = {}): TaxInput => ({ year: "2026-27", age: 30, grossSalary: gross, otherIncome: 0, basicSalary: 0, hraReceived: 0, rentPaid: 0, metro: false, sec80C: 0, nps80CCD1B: 0, employerNps: 0, healthSelf: 0, healthParents: 0, parentsSenior: false, homeLoanInterest: 0, ...more });

describe("income tax", () => {
  // Slab tax before cess from the Budget 2025 rate table, carried into 2026-27.
  it.each([[16e5, 1.2e5], [20e5, 2e5], [24e5, 3e5], [50e5, 10.8e5]])("new regime: taxable ₹%d gives slab tax ₹%d", (income, tax) => {
    const t = taxOn(income, "new", "2026-27", 30);
    expect(t.slabTax).toBeCloseTo(tax, 6);
    expect(t.total).toBe(Math.round(tax * 1.04));
  });
  it("salary of ₹12,75,000 pays nothing", () => expect(compareRegimes(salary(1_275_000)).new.total).toBe(0));
  it("marginal relief: ₹1,000 more salary costs ₹1,040, not ₹62,556", () => expect(compareRegimes(salary(1_276_000)).new.total).toBe(1_040));
  it("marginal relief for ₹12,10,000 taxable caps tax at ₹10,000 plus cess", () => expect(taxOn(1_210_000, "new", "2026-27", 30).total).toBe(10_400));
  it.each([[10e5, 30, 112_500], [10e5, 60, 110_000], [10e5, 80, 100_000]])("old regime: ₹%d at age %d gives slab tax ₹%d", (income, age, tax) => expect(taxOn(income, "old", "2026-27", age).slabTax).toBe(tax));
  it("old regime rebate applies up to ₹5 lakh and stops after", () => {
    expect(taxOn(5e5, "old", "2026-27", 30).total).toBe(0);
    expect(taxOn(500_010, "old", "2026-27", 30).total).toBe(13_002);
  });
  it("surcharge starts above ₹50 lakh with marginal relief", () => {
    // Slab tax 11.1L + 10% would be 12.21L; relief caps it at 10.8L + 1L.
    expect(taxOn(51e5, "new", "2026-27", 30).total).toBe(Math.round(11.8e5 * 1.04));
    const far = taxOn(80e5, "new", "2026-27", 30);
    expect(far.surcharge).toBeCloseTo(far.slabTax * 0.1, 4);
  });
  it("caps the new regime surcharge at 25% and lets the old one reach 37%", () => {
    const n = taxOn(10e7, "new", "2026-27", 30), o = taxOn(10e7, "old", "2026-27", 30);
    expect(n.surcharge / n.slabTax).toBeCloseTo(0.25, 6);
    expect(o.surcharge / o.slabTax).toBeCloseTo(0.37, 6);
  });
  it("never lets one more rupee of income cost more than about one rupee of tax plus cess", () => {
    for (const regime of ["new", "old"] as const)
      for (const edge of regime === "new" ? [12e5, 50e5, 1e7, 2e7] : [50e5, 1e7, 2e7, 5e7])
        expect(taxOn(edge + 100, regime, "2026-27", 30).total - taxOn(edge, regime, "2026-27", 30).total).toBeLessThanOrEqual(105);
  });
  it("applies the least of the three HRA limits", () => {
    expect(hraExemption({ hraReceived: 240_000, rentPaid: 300_000, basicSalary: 600_000, metro: true })).toBe(240_000);
    expect(hraExemption({ hraReceived: 400_000, rentPaid: 300_000, basicSalary: 600_000, metro: true })).toBe(240_000);
    expect(hraExemption({ hraReceived: 400_000, rentPaid: 500_000, basicSalary: 600_000, metro: false })).toBe(240_000);
    expect(hraExemption({ hraReceived: 100_000, rentPaid: 0, basicSalary: 600_000, metro: true })).toBe(0);
  });
  it("caps deductions and finds the break-even", () => {
    const r = compareRegimes(salary(2_000_000, { sec80C: 500_000, healthSelf: 90_000, nps80CCD1B: 90_000, homeLoanInterest: 900_000 }));
    expect(r.old.totalDeductions).toBe(50_000 + 150_000 + 25_000 + 50_000 + 200_000);
    expect(taxOn(2_000_000 - r.breakEven!, "old", "2026-27", 30).total).toBeLessThanOrEqual(r.new.total);
    expect(taxOn(2_000_000 - r.breakEven! + 200, "old", "2026-27", 30).total).toBeGreaterThan(r.new.total);
  });
});

describe("debt payoff", () => {
  const debts = [
    { name: "Card", balance: 40_000, annualRate: 42, minPayment: 2_500 },
    { name: "Bike", balance: 20_000, annualRate: 10, minPayment: 1_500 },
  ];
  it("a single debt behaves like a loan", () => {
    const r = payoff([{ name: "Loan", balance: 100_000, annualRate: 12, minPayment: 8_884.88 }], 0, "avalanche")!;
    expect(r.months).toBe(12);
    expect(r.totalInterest).toBeCloseTo(6_618.55, 0);
  });
  it("avalanche never costs more than snowball", () => {
    const a = payoff(debts, 3_000, "avalanche")!, s = payoff(debts, 3_000, "snowball")!;
    expect(a.totalInterest).toBeLessThan(s.totalInterest);
    expect(a.order[0].name).toBe("Card");
    expect(s.order[0].name).toBe("Bike");
  });
  it("says so when payments do not cover the interest", () => expect(payoff([{ name: "Card", balance: 100_000, annualRate: 42, minPayment: 3_000 }], 0, "avalanche")).toBeNull());
  it("has nothing to do without debts", () => expect(payoff([], 1_000, "snowball")).toMatchObject({ months: 0, totalInterest: 0 }));
});

describe("spending statistics", () => {
  it("takes the median of odd and even lists", () => { expect(median([3, 1, 2])).toBe(2); expect(median([4, 1, 2, 3])).toBe(2.5); expect(median([])).toBe(0); });
  const rows = (amounts: number[], group = "Food") => amounts.map((amount, i) => ({ id: `${group}${i}`, group, amount }));
  it("flags an outlier but not normal variation", () => expect(unusual(rows([300, 320, 280, 350, 310, 290, 3_000])).map((u) => u.amount)).toEqual([3_000]));
  it("stays quiet with little history", () => expect(unusual(rows([300, 3_000]))).toEqual([]));
  it("does not flag a small change in near-identical bills", () => expect(unusual(rows([500, 500, 500, 500, 500, 500, 620]))).toEqual([]));
  it("projects variable spending only, not the rent", () => {
    expect(projectMonth({ date: "2026-06-10", spentVariable: 0, spentFixed: 24_000, upcomingFixed: 0 })).toBe(24_000);
    expect(projectMonth({ date: "2026-06-10", spentVariable: 5_000, spentFixed: 0, upcomingFixed: 1_000 })).toBe(16_000);
    expect(projectMonth({ date: "2026-06-30", spentVariable: 5_000, spentFixed: 0, upcomingFixed: 0 })).toBe(5_000);
  });
});

describe("health score", () => {
  const input: HealthInput = { monthlyIncome: 100_000, monthlySpending: 60_000, essentialSpending: 40_000, monthlyEmi: 10_000, highestDebtRate: 9, liquidSavings: 240_000, emergencyMonths: 6, dependents: 2, termCover: 12_000_000, healthCover: 500_000, budgets: { kept: 4, total: 4 } };
  it("gives full marks when every benchmark is met", () => expect(healthScore(input).overall).toBe(100));
  it("leaves unknown parts out instead of guessing", () => {
    const r = healthScore({ ...input, liquidSavings: null, dependents: null, budgets: { kept: 0, total: 0 } });
    expect(r.known).toBe(2);
    expect(r.overall).toBeNull();
    expect(r.dimensions.find((d) => d.key === "emergency")!.score).toBeNull();
  });
  it("returns no NaN for an empty account (the original app did)", () => {
    const r = healthScore({ monthlyIncome: 0, monthlySpending: 0, essentialSpending: 0, monthlyEmi: 0, highestDebtRate: null, liquidSavings: 0, emergencyMonths: 6, dependents: null, termCover: null, healthCover: null, budgets: { kept: 0, total: 0 } });
    expect(r.overall).toBeNull();
    expect(JSON.stringify(r)).not.toContain("NaN");
  });
  it("marks costly debt down", () => expect(healthScore({ ...input, highestDebtRate: 42 }).dimensions.find((d) => d.key === "debt")!.score).toBe(75));
});

describe("percent change", () => {
  it("has no answer when there is nothing to compare with", () => expect(percentChange(500, 0)).toBeNull());
  it("is measured against the earlier value", () => expect(percentChange(150, 100)).toBe(50));
});
