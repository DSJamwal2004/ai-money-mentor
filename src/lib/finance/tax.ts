/**
 * Indian income tax for resident individuals with salary income.
 *
 * Rules are data keyed by financial year. Budget 2026 left the slabs of both regimes unchanged for 2026-27.
 * Out of scope: capital gains and other special-rate income, business income, agricultural income.
 */
export type Regime = "old" | "new";
type Slab = [upTo: number, percent: number];

interface YearRules {
  newSlabs: Slab[];
  newStandardDeduction: number;
  newRebateLimit: number;
  hraMetros: string[];
}

const NEW_2025: Slab[] = [[4e5, 0], [8e5, 5], [12e5, 10], [16e5, 15], [20e5, 20], [24e5, 25], [Infinity, 30]];

export const TAX_YEARS: Record<string, YearRules> = {
  "2025-26": {
    newSlabs: NEW_2025,
    newStandardDeduction: 75_000,
    newRebateLimit: 12e5,
    hraMetros: ["Delhi", "Mumbai", "Kolkata", "Chennai"],
  },
  "2026-27": {
    newSlabs: NEW_2025,
    newStandardDeduction: 75_000,
    newRebateLimit: 12e5,
    hraMetros: ["Delhi", "Mumbai", "Kolkata", "Chennai", "Bengaluru", "Hyderabad", "Pune", "Ahmedabad"],
  },
};
export const LATEST_TAX_YEAR = "2026-27";

const oldSlabs = (age: number): Slab[] => {
  const exempt = age >= 80 ? 5e5 : age >= 60 ? 3e5 : 2.5e5;
  return [[exempt, 0], ...(exempt < 5e5 ? ([[5e5, 5]] as Slab[]) : []), [10e5, 20], [Infinity, 30]];
};
const SURCHARGE: Slab[] = [[50e5, 0], [1e7, 10], [2e7, 15], [5e7, 25], [Infinity, 37]];

export interface TaxInput {
  year: string;
  age: number;
  grossSalary: number;
  otherIncome: number;
  basicSalary: number; // basic + DA, for HRA and employer NPS limits
  hraReceived: number;
  rentPaid: number;
  metro: boolean;
  sec80C: number;
  nps80CCD1B: number;
  employerNps: number; // included in grossSalary
  healthSelf: number;
  healthParents: number;
  parentsSenior: boolean;
  homeLoanInterest: number; // self-occupied home
}
export interface TaxResult {
  regime: Regime;
  deductions: { label: string; amount: number }[];
  totalDeductions: number;
  taxableIncome: number;
  slabTax: number;
  rebate: number; // section 87A rebate plus its marginal relief
  surcharge: number;
  cess: number;
  total: number;
  effectiveRate: number; // percent of gross income
}

const slabTax = (income: number, slabs: Slab[]) => {
  let tax = 0;
  let from = 0;
  for (const [upTo, pct] of slabs) {
    if (income <= from) break;
    tax += ((Math.min(income, upTo) - from) * pct) / 100;
    from = upTo;
  }
  return tax;
};

/** Tax on a taxable income: rebate, surcharge, both kinds of marginal relief, then 4% cess. */
export function taxOn(taxable: number, regime: Regime, year: string, age: number) {
  const rules = TAX_YEARS[year];
  const slabs = regime === "new" ? rules.newSlabs : oldSlabs(age);
  const base = slabTax(taxable, slabs);
  let rebate = 0;
  if (regime === "new") {
    if (taxable <= rules.newRebateLimit) rebate = base;
    // Marginal relief: tax cannot exceed the income above the limit.
    else rebate = Math.max(0, base - (taxable - rules.newRebateLimit));
  } else if (taxable <= 5e5) rebate = base;
  const afterRebate = base - rebate;

  const pctFor = (income: number) => {
    const pct = SURCHARGE.find(([upTo]) => income <= upTo)![1];
    return regime === "new" ? Math.min(pct, 25) : pct;
  };
  let surcharge = (afterRebate * pctFor(taxable)) / 100;
  if (surcharge > 0) {
    // Marginal relief: crossing a threshold cannot cost more than the income above it.
    const threshold = [...SURCHARGE].reverse().find(([upTo]) => upTo < taxable)![0];
    const atThreshold = slabTax(threshold, slabs) * (1 + pctFor(threshold) / 100);
    surcharge = Math.max(0, Math.min(surcharge, atThreshold + (taxable - threshold) - afterRebate));
  }
  const cess = (afterRebate + surcharge) * 0.04;
  return { slabTax: base, rebate, surcharge, cess, total: Math.round(afterRebate + surcharge + cess) };
}

export const hraExemption = (i: Pick<TaxInput, "hraReceived" | "rentPaid" | "basicSalary" | "metro">) =>
  Math.max(0, Math.min(i.hraReceived, i.rentPaid - 0.1 * i.basicSalary, (i.metro ? 0.5 : 0.4) * i.basicSalary));

function build(i: TaxInput, regime: Regime, deductions: { label: string; amount: number }[]): TaxResult {
  const used = deductions.filter((d) => d.amount > 0);
  const totalDeductions = used.reduce((s, d) => s + d.amount, 0);
  const gross = i.grossSalary + i.otherIncome;
  const taxableIncome = Math.max(0, gross - totalDeductions);
  const t = taxOn(taxableIncome, regime, i.year, i.age);
  return { regime, deductions: used, totalDeductions, taxableIncome, ...t, effectiveRate: gross > 0 ? (t.total / gross) * 100 : 0 };
}

export function compareRegimes(i: TaxInput) {
  const rules = TAX_YEARS[i.year];
  if (!rules) throw new Error(`No tax rules for ${i.year}`);
  const fresh = build(i, "new", [
    { label: "Standard deduction", amount: Math.min(rules.newStandardDeduction, i.grossSalary) },
    { label: "Employer NPS (up to 14% of basic)", amount: Math.min(i.employerNps, 0.14 * i.basicSalary) },
  ]);
  const old = build(i, "old", [
    { label: "Standard deduction", amount: Math.min(50_000, i.grossSalary) },
    { label: "HRA exemption", amount: hraExemption(i) },
    { label: "80C (up to ₹1.5 lakh)", amount: Math.min(i.sec80C, 1.5e5) },
    { label: "Own NPS, 80CCD(1B) (up to ₹50,000)", amount: Math.min(i.nps80CCD1B, 50_000) },
    { label: "Employer NPS (up to 10% of basic)", amount: Math.min(i.employerNps, 0.1 * i.basicSalary) },
    { label: "Health insurance, self and family", amount: Math.min(i.healthSelf, i.age >= 60 ? 50_000 : 25_000) },
    { label: "Health insurance, parents", amount: Math.min(i.healthParents, i.parentsSenior ? 50_000 : 25_000) },
    { label: "Home loan interest (up to ₹2 lakh)", amount: Math.min(i.homeLoanInterest, 2e5) },
  ]);
  const better: Regime | "same" = fresh.total === old.total ? "same" : fresh.total < old.total ? "new" : "old";

  // Total deductions at which the old regime matches the new one.
  const gross = i.grossSalary + i.otherIncome;
  let breakEven: number | null = null;
  if (taxOn(gross, "old", i.year, i.age).total > fresh.total) {
    let lo = 0;
    let hi = gross;
    while (hi - lo > 1) {
      const mid = (lo + hi) / 2;
      if (taxOn(gross - mid, "old", i.year, i.age).total > fresh.total) lo = mid;
      else hi = mid;
    }
    breakEven = Math.ceil(hi / 100) * 100;
  }
  return { new: fresh, old, better, difference: Math.abs(fresh.total - old.total), breakEven };
}
