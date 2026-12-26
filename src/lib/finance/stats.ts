import { dayOf, daysInMonth, monthOf, type ISODate } from "../dates";

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);
export function median(xs: number[]) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
export const percentChange = (now: number, before: number) => (before === 0 ? null : ((now - before) / Math.abs(before)) * 100);

export interface Observation {
  id: string;
  group: string;
  amount: number;
}

/**
 * Flags amounts far above what is normal for their group, using the modified z-score (median and median absolute
 * deviation, Iglewicz and Hoaglin). Unlike mean and standard deviation, one huge purchase cannot hide itself by
 * inflating the baseline. Needs `minHistory` amounts in the group before it says anything.
 */
export function unusual<T extends Observation>(items: T[], opts = { threshold: 3.5, minHistory: 6, minRatio: 2 }) {
  const groups = new Map<string, T[]>();
  for (const i of items) groups.set(i.group, [...(groups.get(i.group) ?? []), i]);
  const out: (T & { typical: number; ratio: number })[] = [];
  for (const g of groups.values()) {
    if (g.length < opts.minHistory) continue;
    const med = median(g.map((x) => x.amount));
    // A floor of 10% of the median keeps near-identical bills from flagging a tiny change.
    const mad = Math.max(median(g.map((x) => Math.abs(x.amount - med))), med * 0.1);
    for (const x of g) {
      const z = (0.6745 * (x.amount - med)) / mad;
      if (z > opts.threshold && x.amount >= med * opts.minRatio) out.push({ ...x, typical: med, ratio: x.amount / med });
    }
  }
  return out.sort((a, b) => b.amount - b.typical - (a.amount - a.typical));
}

export type Pace = "within" | "ahead" | "over";

/**
 * Projects a category to month end. Known upcoming recurring payments are added as they are; only the rest is
 * extrapolated, so paying rent on the 1st does not project thirty rents.
 */
export function projectMonth(o: { date: ISODate; spentVariable: number; spentFixed: number; upcomingFixed: number }) {
  const total = daysInMonth(monthOf(o.date));
  const day = dayOf(o.date);
  // Early in the month there is too little data, so assume at least 5 days have passed.
  const daily = o.spentVariable / Math.max(day, 5);
  return o.spentFixed + o.upcomingFixed + o.spentVariable + daily * (total - day);
}
export const paceOf = (limit: number, spent: number, projected: number): Pace =>
  spent > limit ? "over" : projected > limit ? "ahead" : "within";
