import { monthOf, monthStart, formatDay, type ISODate } from "@/lib/dates";
import { formatWhole } from "@/lib/money";
import { budgetStatus, comparePeriods, debtList, getProfile, goalList, outlook, samePointLastMonth, unusualSpending } from "./analytics";

export interface Insight {
  id: string;
  tone: "alert" | "watch" | "good";
  title: string;
  detail: string;
  ask: string; // a question for the mentor that follows from it
}

/** Rule-based notes, most pressing first. Each one states the figures it rests on. */
export async function insights(userId: string, today: ISODate): Promise<Insight[]> {
  const month = monthOf(today);
  const [profile, o, budgets, odd, cmp, goals, debts] = await Promise.all([
    getProfile(userId), outlook(userId, today), budgetStatus(userId, month, today), unusualSpending(userId, monthStart(month), today),
    comparePeriods(userId, { from: monthStart(month), to: today }, samePointLastMonth(today)), goalList(userId, today), debtList(userId),
  ]);
  const out: Insight[] = [];
  if (o.incomeBasis !== "none" && o.left < 0)
    out.push({ id: "short", tone: "alert", title: `This month is heading ${formatWhole(-o.left)} over your income`, detail: `${formatWhole(o.spent)} spent and ${formatWhole(o.billsDue)} in bills still to come.`, ask: "Why am I over this month and what can I cut?" });
  for (const b of budgets) {
    if (b.pace === "over") out.push({ id: `b-${b.categoryId}`, tone: "alert", title: `${b.name} is ${formatWhole(-b.left)} over budget`, detail: `${formatWhole(b.spent)} spent against a limit of ${formatWhole(b.limit)}.`, ask: `What did I spend on ${b.name} this month?` });
    else if (b.pace === "ahead") out.push({ id: `b-${b.categoryId}`, tone: "watch", title: `${b.name} may go over budget`, detail: `At this pace it reaches ${formatWhole(b.projected)}. The limit is ${formatWhole(b.limit)}.`, ask: `How can I keep ${b.name} within budget?` });
    else if (b.percent >= profile.budgetAlertPercent) out.push({ id: `b-${b.categoryId}`, tone: "watch", title: `${b.name} has used ${Math.round(b.percent)}% of its budget`, detail: `${formatWhole(b.left)} left until the end of the month.`, ask: `What did I spend on ${b.name} this month?` });
  }
  for (const u of odd.slice(0, 2))
    out.push({ id: `u-${u.id}`, tone: "watch", title: `${u.description}: ${formatWhole(u.amount)} is unusual`, detail: `On ${formatDay(u.date)}. A typical ${u.group.toLowerCase()} entry is ${formatWhole(u.typical)}.`, ask: "Show me my unusual spending" });
  const debt = debts.find((d) => d.annualRate >= 18);
  if (debt) out.push({ id: "debt", tone: "alert", title: `${debt.name} charges ${debt.annualRate}% a year`, detail: `Interest is about ${formatWhole((debt.balancePaise * debt.annualRate) / 1200)} a month on the current balance.`, ask: "What is the fastest way to clear my debts?" });
  for (const g of goals) {
    if (g.status === "behind") out.push({ id: `g-${g.id}`, tone: "watch", title: `${g.name} is behind schedule`, detail: `It needs ${formatWhole(g.neededMonthly!)} a month. You have been adding about ${formatWhole(g.monthlyPace)}.`, ask: `How do I get ${g.name} back on track?` });
    if (g.status === "reached") out.push({ id: `g-${g.id}`, tone: "good", title: `${g.name} is fully funded`, detail: `You saved ${formatWhole(g.saved)}.`, ask: "What should my next goal be?" });
  }
  const mover = cmp.categories.find((c) => Math.abs(c.change) >= 100_000 && c.before > 0 && Math.abs(c.percent ?? 0) >= 25);
  if (mover) out.push({ id: "mover", tone: mover.change > 0 ? "watch" : "good", title: `${mover.name} is ${mover.change > 0 ? "up" : "down"} ${formatWhole(Math.abs(mover.change))}`, detail: `${formatWhole(mover.now)} so far, against ${formatWhole(mover.before)} by this point last month.`, ask: "Compare this month with last month" });
  const order = { alert: 0, watch: 1, good: 2 };
  const seen = new Set<string>();
  return out.filter((i) => !seen.has(i.id) && seen.add(i.id)).sort((a, b) => order[a.tone] - order[b.tone]).slice(0, 6);
}
