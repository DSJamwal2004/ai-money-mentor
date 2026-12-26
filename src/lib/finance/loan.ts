/** Reducing-balance loans, the convention Indian banks use for home, car and personal loans. */

export interface LoanInput {
  principal: number; // rupees
  annualRate: number; // percent
  months: number;
}
export interface LoanYear {
  year: number;
  interest: number;
  principal: number;
  balance: number;
}

/** EMI = P·r·(1+r)^n / ((1+r)^n − 1), with r the monthly rate. */
export function emi({ principal, annualRate, months }: LoanInput): number {
  if (principal <= 0 || months <= 0) return 0;
  const r = annualRate / 1200;
  if (r === 0) return principal / months;
  const f = Math.pow(1 + r, months);
  return (principal * r * f) / (f - 1);
}

/** Runs the loan month by month, optionally with an extra monthly payment. */
export function amortise(input: LoanInput, extraMonthly = 0) {
  const payment = emi(input) + Math.max(0, extraMonthly);
  const r = input.annualRate / 1200;
  let balance = input.principal;
  let totalInterest = 0;
  let months = 0;
  const years: LoanYear[] = [];
  while (balance > 0.005 && months < input.months + 1) {
    const interest = balance * r;
    const paid = Math.min(payment, balance + interest);
    const principal = paid - interest;
    balance -= principal;
    totalInterest += interest;
    const y = Math.floor(months / 12);
    years[y] ??= { year: y + 1, interest: 0, principal: 0, balance: 0 };
    years[y].interest += interest;
    years[y].principal += principal;
    years[y].balance = Math.max(0, balance);
    months++;
  }
  return { emi: emi(input), months, totalInterest, totalPaid: input.principal + totalInterest, years };
}

export function prepaymentEffect(input: LoanInput, extraMonthly: number) {
  const base = amortise(input);
  const faster = amortise(input, extraMonthly);
  return {
    base,
    faster,
    interestSaved: base.totalInterest - faster.totalInterest,
    monthsSaved: base.months - faster.months,
  };
}
