export interface Debt {
  name: string;
  balance: number; // rupees
  annualRate: number; // percent
  minPayment: number; // rupees a month
}
export type Strategy = "avalanche" | "snowball";

export interface PayoffResult {
  months: number;
  totalInterest: number;
  order: { name: string; month: number }[];
  balances: number[]; // total outstanding after each month, starting with month 0
}

/**
 * Month-by-month payoff. Each debt gets its minimum; whatever is left of the fixed monthly budget goes to the
 * priority debt: highest rate (avalanche) or smallest balance (snowball). Payments freed by a cleared debt roll over.
 * Returns null when the payments never clear the debt.
 */
export function payoff(debts: Debt[], extra: number, strategy: Strategy): PayoffResult | null {
  const list = debts.filter((d) => d.balance > 0).map((d) => ({ ...d }));
  const budget = list.reduce((s, d) => s + d.minPayment, 0) + Math.max(0, extra);
  const total = () => list.reduce((s, d) => s + d.balance, 0);
  const order: PayoffResult["order"] = [];
  const balances = [total()];
  let totalInterest = 0;
  let month = 0;
  while (total() > 0.005) {
    if (++month > 1200) return null;
    let left = budget;
    for (const d of list) {
      if (d.balance <= 0) continue;
      const interest = (d.balance * d.annualRate) / 1200;
      totalInterest += interest;
      d.balance += interest;
    }
    const pay = (d: Debt, amount: number) => {
      const p = Math.min(amount, d.balance, left);
      d.balance -= p;
      left -= p;
      if (d.balance <= 0.005 && p > 0) {
        d.balance = 0;
        order.push({ name: d.name, month });
      }
    };
    for (const d of list) if (d.balance > 0) pay(d, d.minPayment);
    const priority = list
      .filter((d) => d.balance > 0)
      .sort((a, b) => (strategy === "avalanche" ? b.annualRate - a.annualRate || a.balance - b.balance : a.balance - b.balance));
    for (const d of priority) if (left > 0) pay(d, left);
    balances.push(total());
    if (month > 12 && balances[month] >= balances[month - 12]) return null; // not falling: it will never clear
  }
  return { months: month, totalInterest, order, balances };
}
