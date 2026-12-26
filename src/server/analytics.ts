import { and, asc, between, desc, eq, gte, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { categories, contributions, debts, goals, profiles, transactions } from "@/db/schema";
import { addMonths, dayOf, daysInMonth, monthEnd, monthOf, monthStart, monthsUntil, PER_MONTH, type ISODate, type Month } from "@/lib/dates";
import { healthScore } from "@/lib/finance/health";
import { mean, paceOf, percentChange, projectMonth, unusual } from "@/lib/finance/stats";
import { listRecurring, upcomingFrom } from "./recurring";

const total = (cond?: ReturnType<typeof sql>) => sql`coalesce(sum(${transactions.amountPaise}) ${cond ? sql`filter (where ${cond})` : sql``}, 0)`.mapWith(Number);
const isIncome = sql`${categories.group} = 'income'`;
const isSpending = sql`${categories.group} in ('need', 'want')`;
const isSaving = sql`${categories.group} = 'saving'`;
const joinCategory = eq(categories.id, transactions.categoryId);
const inRange = (userId: string, from: ISODate, to: ISODate) => and(eq(transactions.userId, userId), between(transactions.occurredOn, from, to));

export interface MonthFlow { month: Month; income: number; spending: number; saved: number; left: number }

/** One row per month, oldest first. Months without entries are included as zeros. */
export async function cashFlow(userId: string, months: number, until: Month): Promise<MonthFlow[]> {
  const first = addMonths(until, 1 - months);
  const month = sql<string>`to_char(${transactions.occurredOn}, 'YYYY-MM')`;
  const rows = await db.select({ month, income: total(isIncome), spending: total(isSpending), saved: total(isSaving) })
    .from(transactions).innerJoin(categories, joinCategory)
    .where(inRange(userId, monthStart(first), monthEnd(until))).groupBy(month);
  const by = new Map(rows.map((r) => [r.month, r]));
  return Array.from({ length: months }, (_, i) => {
    const m = addMonths(first, i);
    const r = by.get(m) ?? { income: 0, spending: 0, saved: 0 };
    return { month: m, income: r.income, spending: r.spending, saved: r.saved, left: r.income - r.spending - r.saved };
  });
}

export async function totals(userId: string, from: ISODate, to: ISODate) {
  const [r] = await db.select({ income: total(isIncome), spending: total(isSpending), saved: total(isSaving), count: sql`count(*)`.mapWith(Number) })
    .from(transactions).innerJoin(categories, joinCategory).where(inRange(userId, from, to));
  return r;
}

export async function byCategory(userId: string, from: ISODate, to: ISODate, kind: "income" | "expense" = "expense") {
  return db.select({ categoryId: categories.id, name: categories.name, group: categories.group, icon: categories.icon, total: total(), count: sql`count(*)`.mapWith(Number) })
    .from(transactions).innerJoin(categories, joinCategory)
    .where(and(inRange(userId, from, to), eq(transactions.kind, kind)))
    .groupBy(categories.id).orderBy(desc(sql`sum(${transactions.amountPaise})`));
}
export type CategoryTotal = Awaited<ReturnType<typeof byCategory>>[number];

export async function topMerchants(userId: string, from: ISODate, to: ISODate, take = 5) {
  return db.select({ merchant: sql<string>`(array_agg(${transactions.description} order by ${transactions.occurredOn} desc))[1]`, total: total(), count: sql`count(*)`.mapWith(Number) })
    .from(transactions).innerJoin(categories, joinCategory)
    .where(and(inRange(userId, from, to), isSpending, ne(transactions.merchantKey, "")))
    .groupBy(transactions.merchantKey).orderBy(desc(sql`sum(${transactions.amountPaise})`)).limit(take);
}

export async function dailySpending(userId: string, month: Month) {
  const rows = await db.select({ day: transactions.occurredOn, total: total() }).from(transactions).innerJoin(categories, joinCategory)
    .where(and(inRange(userId, monthStart(month), monthEnd(month)), isSpending)).groupBy(transactions.occurredOn).orderBy(asc(transactions.occurredOn));
  return new Map(rows.map((r) => [dayOf(r.day), r.total]));
}

/** Spending far above normal for its category, judged against six months of history. */
export async function unusualSpending(userId: string, from: ISODate, to: ISODate) {
  const rows = await db.select({ id: transactions.id, group: categories.name, amount: transactions.amountPaise, description: transactions.description, date: transactions.occurredOn })
    .from(transactions).innerJoin(categories, joinCategory)
    .where(and(inRange(userId, monthStart(addMonths(monthOf(to), -5)), to), isSpending, ne(transactions.source, "recurring")));
  return unusual(rows).filter((r) => r.date >= from);
}

/** The limit in force for each category in a month: the latest row at or before it. */
export async function budgetStatus(userId: string, month: Month, today: ISODate) {
  const start = monthStart(month);
  const limits = await db.execute<{ category_id: string; name: string; icon: string; limit_paise: string }>(sql`
    select l.category_id, c.name, c.icon, l.limit_paise from (
      select distinct on (category_id) category_id, limit_paise from budgets
      where user_id = ${userId} and from_month <= ${start} order by category_id, from_month desc
    ) l join categories c on c.id = l.category_id
    where l.limit_paise > 0 and c.archived_at is null order by l.limit_paise desc`);
  if (!limits.rows.length) return [];
  const spent = await db.select({ id: transactions.categoryId, fixed: total(sql`${transactions.source} = 'recurring'`), all: total() })
    .from(transactions).where(and(inRange(userId, start, monthEnd(month)), eq(transactions.kind, "expense"))).groupBy(transactions.categoryId);
  const by = new Map(spent.map((s) => [s.id, s]));
  const current = month === monthOf(today);
  const upcoming = current ? upcomingFrom(await listRecurring(userId), today, monthEnd(month)) : [];
  return limits.rows.map((l) => {
    const limit = Number(l.limit_paise);
    const s = by.get(l.category_id) ?? { fixed: 0, all: 0 };
    const upcomingFixed = upcoming.filter((u) => u.categoryId === l.category_id && u.kind === "expense").reduce((a, u) => a + u.amountPaise, 0);
    const projected = current ? Math.round(projectMonth({ date: today, spentVariable: s.all - s.fixed, spentFixed: s.fixed, upcomingFixed })) : s.all;
    return { categoryId: l.category_id, name: l.name, icon: l.icon, limit, spent: s.all, left: limit - s.all, projected, percent: (s.all / limit) * 100, pace: paceOf(limit, s.all, projected) };
  });
}
export type BudgetItem = Awaited<ReturnType<typeof budgetStatus>>[number];

export async function goalList(userId: string, today: ISODate) {
  const since = monthStart(addMonths(monthOf(today), -3));
  const rows = await db.select({
    goal: goals,
    saved: sql`coalesce(sum(${contributions.amountPaise}), 0)`.mapWith(Number),
    recent: sql`coalesce(sum(${contributions.amountPaise}) filter (where ${contributions.contributedOn} >= ${since}), 0)`.mapWith(Number),
    first: sql<string | null>`min(${contributions.contributedOn})::text`,
  }).from(goals).leftJoin(contributions, eq(contributions.goalId, goals.id)).where(eq(goals.userId, userId)).groupBy(goals.id).orderBy(asc(goals.createdAt), asc(goals.name));
  return rows.map(({ goal: g, saved, recent, first }) => {
    const remaining = Math.max(0, g.targetPaise - saved);
    const months = g.targetDate ? monthsUntil(today, g.targetDate) : null;
    const span = first ? Math.min(4, Math.max(1, monthsUntil(first, today) + 1)) : 1;
    const monthlyPace = Math.max(0, Math.round(recent / span));
    const neededMonthly = remaining === 0 ? 0 : months === null ? null : months === 0 ? remaining : Math.ceil(remaining / months);
    const monthsAtPace = remaining === 0 ? 0 : monthlyPace > 0 ? Math.ceil(remaining / monthlyPace) : null;
    const status = remaining === 0 ? "reached" : months === 0 ? "overdue" : neededMonthly === null ? "open" : monthlyPace >= neededMonthly ? "on_track" : "behind";
    return { ...g, saved, remaining, percent: Math.min(100, (Math.max(0, saved) / g.targetPaise) * 100), monthsLeft: months, monthlyPace, neededMonthly, monthsAtPace, status: status as "reached" | "overdue" | "open" | "on_track" | "behind" };
  });
}
export type GoalItem = Awaited<ReturnType<typeof goalList>>[number];

export const debtList = (userId: string) => db.select().from(debts).where(eq(debts.userId, userId)).orderBy(desc(debts.annualRate));
export type DebtItem = Awaited<ReturnType<typeof debtList>>[number];

export const getProfile = async (userId: string) => (await db.select().from(profiles).where(eq(profiles.userId, userId)))[0];

/**
 * What is left to spend this month: income received and still due, minus spending, money set aside and known
 * payments to come. If no income is recorded or scheduled, the average of recent months is used and labelled so.
 */
export async function outlook(userId: string, today: ISODate) {
  const month = monthOf(today);
  const end = monthEnd(month);
  const [now, rules, flow, daily] = await Promise.all([totals(userId, monthStart(month), end), listRecurring(userId), cashFlow(userId, 4, month), dailySpending(userId, month)]);
  const upcoming = upcomingFrom(rules, today, end);
  const add = (f: (u: (typeof upcoming)[number]) => boolean) => upcoming.filter(f).reduce((s, u) => s + u.amountPaise, 0);
  const incomeDue = add((u) => u.kind === "income");
  const billsDue = add((u) => u.kind === "expense" && u.group !== "saving");
  const savingDue = add((u) => u.group === "saving");
  const past = flow.slice(0, 3).filter((f) => f.income > 0);
  const actual = now.income + incomeDue;
  const incomeBasis = actual > 0 ? ("recorded" as const) : past.length ? ("average" as const) : ("none" as const);
  const income = actual > 0 ? actual : Math.round(mean(past.map((f) => f.income)));
  const available = income - now.saved - savingDue;
  const left = available - now.spending - billsDue;
  const days = daysInMonth(month);
  const daysLeft = days - dayOf(today) + 1;
  let run = 0;
  const line = Array.from({ length: days }, (_, i) => {
    const day = i + 1;
    run += daily.get(day) ?? 0;
    return { day, spent: day <= dayOf(today) ? run : null };
  });
  return { month, today, days, daysLeft, income, incomeBasis, spent: now.spending, saved: now.saved, incomeDue, billsDue, savingDue, available, left, perDay: Math.max(0, Math.floor(left / daysLeft)), line, upcoming, count: now.count };
}
export type Outlook = Awaited<ReturnType<typeof outlook>>;

/** Averages over up to three finished months that have entries. */
export async function averages(userId: string, today: ISODate) {
  const last = addMonths(monthOf(today), -1);
  const flow = (await cashFlow(userId, 3, last)).filter((f) => f.income > 0 || f.spending > 0);
  const from = monthStart(flow[0]?.month ?? last);
  const cats = flow.length ? await byCategory(userId, from, monthEnd(last)) : [];
  const per = (n: number) => (flow.length ? Math.round(n / flow.length) : 0);
  const sumOf = (f: (c: CategoryTotal) => boolean) => cats.filter(f).reduce((s, c) => s + c.total, 0);
  return { months: flow.length, income: per(flow.reduce((s, f) => s + f.income, 0)), spending: per(flow.reduce((s, f) => s + f.spending, 0)), saved: per(flow.reduce((s, f) => s + f.saved, 0)), essentials: per(sumOf((c) => c.group === "need")), byCategory: cats.map((c) => ({ ...c, average: per(c.total) })) };
}

export async function health(userId: string, today: ISODate) {
  const last = addMonths(monthOf(today), -1);
  const [avg, profile, owed, kept] = await Promise.all([averages(userId, today), getProfile(userId), debtList(userId), budgetStatus(userId, last, today)]);
  const r = (n: number | null) => (n === null ? null : n / 100);
  return healthScore({
    monthlyIncome: avg.income / 100, monthlySpending: avg.spending / 100, essentialSpending: avg.essentials / 100,
    monthlyEmi: owed.reduce((s, d) => s + d.minPaymentPaise, 0) / 100,
    highestDebtRate: owed.length ? Math.max(...owed.map((d) => d.annualRate)) : null,
    liquidSavings: r(profile.liquidSavingsPaise), emergencyMonths: profile.emergencyMonths, dependents: profile.dependents,
    termCover: r(profile.termCoverPaise), healthCover: r(profile.healthCoverPaise),
    budgets: { kept: kept.filter((b) => b.spent <= b.limit).length, total: kept.length },
  });
}

/** Same day range in both months, so a half-finished month is never compared with a full one. */
export async function comparePeriods(userId: string, a: { from: ISODate; to: ISODate }, b: { from: ISODate; to: ISODate }) {
  const [ta, tb, ca, cb] = await Promise.all([totals(userId, a.from, a.to), totals(userId, b.from, b.to), byCategory(userId, a.from, a.to), byCategory(userId, b.from, b.to)]);
  const names = new Map([...ca, ...cb].filter((c) => c.group !== "saving").map((c) => [c.categoryId, c.name]));
  const changes = [...names].map(([id, name]) => {
    const now = ca.find((c) => c.categoryId === id)?.total ?? 0;
    const before = cb.find((c) => c.categoryId === id)?.total ?? 0;
    return { name, now, before, change: now - before, percent: percentChange(now, before) };
  }).sort((x, y) => Math.abs(y.change) - Math.abs(x.change));
  return { now: ta, before: tb, change: ta.spending - tb.spending, percent: percentChange(ta.spending, tb.spending), categories: changes };
}
export function samePointLastMonth(today: ISODate) {
  const m = addMonths(monthOf(today), -1);
  return { from: monthStart(m), to: `${m}-${String(Math.min(dayOf(today), daysInMonth(m))).padStart(2, "0")}` };
}

export const monthlyRecurring = (rules: { kind: string; amountPaise: number; frequency: keyof typeof PER_MONTH; next: string | null }[], kind: "income" | "expense") =>
  Math.round(rules.filter((r) => r.kind === kind && r.next).reduce((s, r) => s + r.amountPaise * PER_MONTH[r.frequency], 0));

export const hasEntries = async (userId: string) =>
  (await db.select({ id: transactions.id }).from(transactions).where(and(eq(transactions.userId, userId), gte(transactions.occurredOn, "1970-01-01"))).limit(1)).length > 0;
