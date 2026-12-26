/**
 * Money health score. Every dimension comes from the user's records or profile. A dimension without data is left
 * out and the remaining weights are rescaled; nothing is filled in with a default.
 */
export interface HealthInput {
  monthlyIncome: number;
  monthlySpending: number;
  essentialSpending: number;
  monthlyEmi: number;
  highestDebtRate: number | null;
  liquidSavings: number | null;
  emergencyMonths: number; // target
  dependents: number | null;
  termCover: number | null;
  healthCover: number | null;
  budgets: { kept: number; total: number };
}
export interface HealthDimension {
  key: "savings" | "emergency" | "debt" | "protection" | "budgets";
  label: string;
  weight: number;
  score: number | null;
  detail: string;
  next: string | null;
}
const clamp = (n: number) => Math.max(0, Math.min(100, n));
const pct = (n: number) => `${Math.round(n)}%`;

export function healthScore(i: HealthInput) {
  const hasFlow = i.monthlyIncome > 0;
  const rate = hasFlow ? ((i.monthlyIncome - i.monthlySpending) / i.monthlyIncome) * 100 : 0;
  const covered = i.essentialSpending > 0 && i.liquidSavings !== null ? i.liquidSavings / i.essentialSpending : null;
  const emiRatio = hasFlow ? (i.monthlyEmi / i.monthlyIncome) * 100 : 0;
  const costly = (i.highestDebtRate ?? 0) >= 18;

  const healthPart = i.healthCover === null ? null : clamp((i.healthCover / 5e5) * 100);
  const termPart = i.termCover === null || !hasFlow ? null : clamp((i.termCover / (i.monthlyIncome * 120)) * 100);
  const parts = (i.dependents ? [healthPart, termPart] : [healthPart]).filter((x): x is number => x !== null);
  const protection = i.dependents === null || !parts.length ? null : parts.reduce((a, b) => a + b, 0) / parts.length;

  const dims: HealthDimension[] = [
    {
      key: "savings", label: "Saving", weight: 30,
      score: hasFlow ? clamp(rate * 5) : null,
      detail: hasFlow ? `You keep ${pct(rate)} of your income` : "Add income and spending for a full month",
      next: hasFlow && rate < 20 ? "Work towards keeping 20% of your income" : null,
    },
    {
      key: "emergency", label: "Emergency fund", weight: 25,
      score: covered === null ? null : clamp((covered / i.emergencyMonths) * 100),
      detail: covered === null ? "Add your savings balance in Settings" : `Covers ${covered.toFixed(1)} of ${i.emergencyMonths} months of essentials`,
      next: covered !== null && covered < i.emergencyMonths ? "Build this before taking on longer-term goals" : null,
    },
    {
      key: "debt", label: "Debt load", weight: 20,
      score: hasFlow ? clamp(100 - (Math.max(0, emiRatio - 20) / 30) * 100 - (costly ? 25 : 0)) : null,
      detail: hasFlow ? (i.monthlyEmi > 0 ? `Loan payments take ${pct(emiRatio)} of income` : "No loan payments") : "Add your income first",
      next: costly ? `Clear the debt charging ${i.highestDebtRate}% first` : emiRatio > 35 ? "Avoid new loans until payments fall below 35%" : null,
    },
    {
      key: "protection", label: "Protection", weight: 15,
      score: protection,
      detail: protection === null ? "Add insurance and dependents in Settings" : i.dependents ? "Health and life cover against common benchmarks" : "Health cover against a ₹5 lakh benchmark",
      next: protection !== null && protection < 80 ? "Review whether your cover would be enough" : null,
    },
    {
      key: "budgets", label: "Budgets kept", weight: 10,
      score: i.budgets.total ? (i.budgets.kept / i.budgets.total) * 100 : null,
      detail: i.budgets.total ? `${i.budgets.kept} of ${i.budgets.total} budgets kept last month` : "Set a budget to track this",
      next: i.budgets.total && i.budgets.kept < i.budgets.total ? "Adjust limits you keep missing" : null,
    },
  ];
  const known = dims.filter((d) => d.score !== null);
  const weight = known.reduce((s, d) => s + d.weight, 0);
  // One or two dimensions are not enough to call it a score.
  const overall = known.length >= 3 ? Math.round(known.reduce((s, d) => s + d.score! * d.weight, 0) / weight) : null;
  return { overall, dimensions: dims.map((d) => ({ ...d, score: d.score === null ? null : Math.round(d.score) })), known: known.length };
}
export type HealthResult = ReturnType<typeof healthScore>;
