import "server-only";
import { z } from "zod";
import { calculate } from "@/lib/ai/calculate";
import { CONCEPT_KEYS, CONCEPTS } from "@/lib/ai/concepts";
import type { Proposal } from "@/lib/ai/types";
import { addDays, addMonths, financialYear, formatDate, formatMonth, isISODate, monthEnd, monthOf, monthStart, type ISODate } from "@/lib/dates";
import { payoff } from "@/lib/finance/debts";
import { inToday, monthlyForTarget, monthsToTarget, project } from "@/lib/finance/growth";
import { prepaymentEffect } from "@/lib/finance/loan";
import { compareRegimes, LATEST_TAX_YEAR, TAX_YEARS } from "@/lib/finance/tax";
import { averages, budgetStatus, byCategory, cashFlow, comparePeriods, debtList, goalList, health, outlook, topMerchants, totals, unusualSpending } from "../analytics";
import { listRecurring, upcomingFrom } from "../recurring";
import { listCategories, listTransactions } from "../transactions";

/** The user is fixed here by the server. No tool takes a user id, so a model cannot ask for someone else's data. */
export interface ToolContext {
  userId: string;
  today: ISODate;
  proposals: Proposal[];
}
interface Tool<S extends z.ZodObject = z.ZodObject> {
  name: string;
  description: string;
  schema: S;
  label: (args: z.infer<S>) => string;
  run: (ctx: ToolContext, args: z.infer<S>) => Promise<unknown>;
}
const tool = <S extends z.ZodObject>(t: Tool<S>) => t as unknown as Tool;

const rs = (paise: number) => Math.round(paise) / 100;
const whole = (rupees: number) => Math.round(rupees);
const pc = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);
const date = z.string().refine(isISODate, "Use YYYY-MM-DD").describe("YYYY-MM-DD");
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).describe("YYYY-MM");
const amount = z.number().positive().max(1e10).describe("Rupees");
const range = (a: { from: string; to: string }) => `${formatDate(a.from)} to ${formatDate(a.to)}`;

async function resolveCategory(userId: string, name: string) {
  const cats = await listCategories(userId);
  const q = name.toLowerCase();
  const hit = cats.find((c) => c.name.toLowerCase() === q) ?? cats.find((c) => c.name.toLowerCase().includes(q));
  if (!hit) throw new Error(`No category called "${name}". Categories: ${cats.map((c) => c.name).join(", ")}`);
  return hit;
}

export const TOOLS: Tool[] = [
  tool({
    name: "get_month_overview",
    description: "Income, spending, money set aside and what is left. For the current month it also returns the amount still available, bills to come and a safe daily amount. Start here for questions about how the user is doing or whether they can afford something.",
    schema: z.object({ month: month.optional() }),
    label: (a) => `Overview of ${a.month ? formatMonth(a.month) : "this month"}`,
    run: async ({ userId, today }, a) => {
      const m = a.month ?? monthOf(today);
      const avg = await averages(userId, today);
      const average = { months_used: avg.months, income: rs(avg.income), spending: rs(avg.spending), set_aside: rs(avg.saved), essentials: rs(avg.essentials) };
      if (m !== monthOf(today)) {
        const t = await totals(userId, monthStart(m), monthEnd(m));
        return { month: m, income: rs(t.income), spending: rs(t.spending), set_aside: rs(t.saved), left: rs(t.income - t.spending - t.saved), entries: t.count, recent_average: average };
      }
      const o = await outlook(userId, today);
      return {
        month: m, income: rs(o.income), income_basis: o.incomeBasis === "average" ? "average of recent months, nothing recorded yet" : o.incomeBasis, spending_so_far: rs(o.spent), set_aside: rs(o.saved),
        bills_still_due: rs(o.billsDue), savings_still_due: rs(o.savingDue), left_to_spend: rs(o.left), days_left_including_today: o.daysLeft, safe_per_day: rs(o.perDay), recent_average: average,
      };
    },
  }),
  tool({
    name: "get_spending_breakdown",
    description: "Totals by category and the largest merchants for a date range.",
    schema: z.object({ from: date, to: date }),
    label: (a) => `Spending by category, ${range(a)}`,
    run: async ({ userId }, a) => {
      const [t, cats, top] = await Promise.all([totals(userId, a.from, a.to), byCategory(userId, a.from, a.to), topMerchants(userId, a.from, a.to)]);
      return {
        ...a, total_spending: rs(t.spending), set_aside: rs(t.saved), income: rs(t.income),
        categories: cats.map((c) => ({ name: c.name, type: c.group, total: rs(c.total), entries: c.count, percent_of_spending: c.group === "saving" ? null : pc(t.spending ? (c.total / t.spending) * 100 : 0) })),
        top_merchants: top.map((m) => ({ description: m.merchant, total: rs(m.total), entries: m.count })),
      };
    },
  }),
  tool({
    name: "compare_spending",
    description: "Compares spending in two date ranges, by category. Use ranges of equal length; for an unfinished month compare the same days of the earlier month.",
    schema: z.object({ from: date, to: date, earlier_from: date, earlier_to: date }),
    label: (a) => `Compared ${range(a)} with ${range({ from: a.earlier_from, to: a.earlier_to })}`,
    run: async ({ userId }, a) => {
      const c = await comparePeriods(userId, a, { from: a.earlier_from, to: a.earlier_to });
      return { spending: rs(c.now.spending), earlier_spending: rs(c.before.spending), change: rs(c.change), change_percent: pc(c.percent), income: rs(c.now.income), earlier_income: rs(c.before.income), categories: c.categories.map((x) => ({ name: x.name, amount: rs(x.now), earlier: rs(x.before), change: rs(x.change), change_percent: pc(x.percent) })) };
    },
  }),
  tool({
    name: "search_transactions",
    description: "Finds individual entries by text, category, type, dates or minimum amount, with the count and total of everything that matches.",
    schema: z.object({ text: z.string().max(80).optional(), category: z.string().max(80).optional(), kind: z.enum(["income", "expense"]).optional(), from: date.optional(), to: date.optional(), min_amount: amount.optional(), sort: z.enum(["newest", "largest"]).optional(), limit: z.number().int().min(1).max(25).optional() }),
    label: (a) => `Entries${a.text ? ` matching “${a.text}”` : ""}${a.category ? ` in ${a.category}` : ""}${a.from && a.to ? `, ${range({ from: a.from, to: a.to })}` : ""}`,
    run: async ({ userId }, a) => {
      const categoryId = a.category ? (await resolveCategory(userId, a.category)).id : undefined;
      const r = await listTransactions(userId, { text: a.text, categoryId, kind: a.kind, from: a.from, to: a.to, minPaise: a.min_amount && Math.round(a.min_amount * 100), sort: a.sort ?? "newest" }, 1, a.limit ?? 10);
      return { matches: r.count, total_expense: rs(r.expense), total_income: rs(r.income), entries: r.items.map((t) => ({ date: t.occurredOn, description: t.description, category: t.category, kind: t.kind, amount: rs(t.amountPaise) })) };
    },
  }),
  tool({
    name: "get_cash_flow",
    description: "Income, spending, money set aside and what was left for each recent month. Use for trends.",
    schema: z.object({ months: z.number().int().min(2).max(24) }),
    label: (a) => `Cash flow over ${a.months} months`,
    run: async ({ userId, today }, a) => (await cashFlow(userId, a.months, monthOf(today))).map((f) => ({ month: f.month, finished: f.month < monthOf(today), income: rs(f.income), spending: rs(f.spending), set_aside: rs(f.saved), left: rs(f.left), savings_rate_percent: f.income ? pc(((f.income - f.spending) / f.income) * 100) : null })),
  }),
  tool({
    name: "get_budgets",
    description: "Each category budget with the amount spent, the amount left and a projection to the end of the month.",
    schema: z.object({ month: month.optional() }),
    label: (a) => `Budgets for ${a.month ? formatMonth(a.month) : "this month"}`,
    run: async ({ userId, today }, a) => (await budgetStatus(userId, a.month ?? monthOf(today), today)).map((b) => ({ category: b.name, limit: rs(b.limit), spent: rs(b.spent), left: rs(b.left), over_by: rs(Math.max(0, -b.left)), percent_used: pc(b.percent), projected_month_end: rs(b.projected), pace: b.pace })),
  }),
  tool({
    name: "get_goals",
    description: "Savings goals: target, amount saved, the monthly amount needed and the recent monthly pace.",
    schema: z.object({}),
    label: () => "Your goals",
    run: async ({ userId, today }) => (await goalList(userId, today)).map((g) => ({ name: g.name, target: rs(g.targetPaise), saved: rs(g.saved), remaining: rs(g.remaining), percent: pc(g.percent), target_date: g.targetDate, needed_per_month: g.neededMonthly === null ? null : rs(g.neededMonthly), recent_pace_per_month: rs(g.monthlyPace), months_at_pace: g.monthsAtPace, status: g.status })),
  }),
  tool({
    name: "get_upcoming_payments",
    description: "Scheduled recurring payments and income due in the next days.",
    schema: z.object({ days: z.number().int().min(1).max(90) }),
    label: (a) => `Payments due in the next ${a.days} days`,
    run: async ({ userId, today }, a) => {
      const list = upcomingFrom(await listRecurring(userId), today, addDays(today, a.days));
      return { total_out: rs(list.filter((u) => u.kind === "expense").reduce((s, u) => s + u.amountPaise, 0)), total_in: rs(list.filter((u) => u.kind === "income").reduce((s, u) => s + u.amountPaise, 0)), payments: list.map((u) => ({ date: u.date, description: u.description, amount: rs(u.amountPaise), kind: u.kind })) };
    },
  }),
  tool({
    name: "find_unusual_spending",
    description: "Entries far above the usual amount for their category, judged against six months of history.",
    schema: z.object({ from: date, to: date }),
    label: (a) => `Unusual spending, ${range(a)}`,
    run: async ({ userId }, a) => (await unusualSpending(userId, a.from, a.to)).slice(0, 10).map((u) => ({ date: u.date, description: u.description, category: u.group, amount: rs(u.amount), typical_for_category: rs(u.typical), times_typical: pc(u.ratio) })),
  }),
  tool({
    name: "get_health_score",
    description: "Money health score out of 100 with the score and reason for each part. Parts without data have a null score.",
    schema: z.object({}),
    label: () => "Money health score",
    run: async ({ userId, today }) => health(userId, today),
  }),
  tool({
    name: "plan_debt_payoff",
    description: "The user's debts, and how long and how much interest it takes to clear them with an optional extra monthly payment, highest rate first or smallest balance first.",
    schema: z.object({ extra_per_month: z.number().min(0).max(1e8).optional() }),
    label: (a) => `Debt payoff${a.extra_per_month ? ` with ₹${a.extra_per_month.toLocaleString("en-IN")} extra a month` : ""}`,
    run: async ({ userId }, a) => {
      const list = (await debtList(userId)).map((d) => ({ name: d.name, balance: rs(d.balancePaise), annualRate: d.annualRate, minPayment: rs(d.minPaymentPaise) }));
      const show = (r: ReturnType<typeof payoff>) => (r ? { months: r.months, total_interest: whole(r.totalInterest), cleared_in_order: r.order } : "The payments do not cover the interest, so this never clears");
      const base = payoff(list, 0, "avalanche");
      const fast = payoff(list, a.extra_per_month ?? 0, "avalanche");
      return { debts: list, total_owed: list.reduce((s, d) => s + d.balance, 0), minimum_payments: list.reduce((s, d) => s + d.minPayment, 0), extra_per_month: a.extra_per_month ?? 0, minimum_only: show(base), highest_rate_first: show(fast), smallest_balance_first: show(payoff(list, a.extra_per_month ?? 0, "snowball")), interest_saved_by_extra: base && fast ? whole(base.totalInterest - fast.totalInterest) : null };
    },
  }),
  tool({
    name: "calculate_loan",
    description: "EMI, total interest and the effect of an extra monthly payment for a reducing-balance loan.",
    schema: z.object({ principal: amount, annual_rate_percent: z.number().min(0).max(60), months: z.number().int().min(1).max(480), extra_per_month: z.number().min(0).max(1e8).optional() }),
    label: () => "Loan calculation",
    run: async (_, a) => {
      const r = prepaymentEffect({ principal: a.principal, annualRate: a.annual_rate_percent, months: a.months }, a.extra_per_month ?? 0);
      return { ...a, emi: whole(r.base.emi), total_interest: whole(r.base.totalInterest), total_paid: whole(r.base.totalPaid), ...(a.extra_per_month ? { with_extra: { months: r.faster.months, months_saved: r.monthsSaved, total_interest: whole(r.faster.totalInterest), interest_saved: whole(r.interestSaved) } } : {}) };
    },
  }),
  tool({
    name: "project_savings",
    description: "Future value of a starting amount plus monthly deposits at an assumed yearly return. An illustration, never a forecast. State the assumed return in the answer.",
    schema: z.object({ initial: z.number().min(0).max(1e10).optional(), monthly: z.number().min(0).max(1e9).optional(), annual_return_percent: z.number().min(0).max(20), years: z.number().int().min(1).max(50), inflation_percent: z.number().min(0).max(15).optional() }),
    label: () => "Savings projection",
    run: async (_, a) => {
      const p = project({ initial: a.initial ?? 0, monthly: a.monthly ?? 0, annualPercent: a.annual_return_percent, years: a.years });
      const inflation = a.inflation_percent ?? 6;
      return { ...a, inflation_percent: inflation, invested: whole(p.invested), value: whole(p.value), gain: whole(p.gain), value_in_todays_money: whole(inToday(p.value, inflation, a.years)) };
    },
  }),
  tool({
    name: "plan_savings_target",
    description: "Monthly amount needed to reach a target in a number of months, or the months needed with a given monthly amount. Assumes a 0% return unless one is given.",
    schema: z.object({ target: amount, already_saved: z.number().min(0).max(1e10).optional(), months: z.number().int().min(1).max(600).optional(), monthly: amount.optional(), annual_return_percent: z.number().min(0).max(20).optional() }),
    label: () => "Savings target",
    run: async ({ userId, today }, a) => {
      const rate = a.annual_return_percent ?? 0;
      const avg = await averages(userId, today);
      return { ...a, annual_return_percent: rate, monthly_needed: a.months ? Math.ceil(monthlyForTarget(a.target, a.already_saved ?? 0, rate, a.months)) : null, months_needed: a.monthly ? monthsToTarget(a.target, a.already_saved ?? 0, rate, a.monthly) : null, recent_average_left_each_month: rs(avg.income - avg.spending - avg.saved) };
    },
  }),
  tool({
    name: "simulate_spending_change",
    description: "What changes if the user spends less or more in a category: monthly and yearly effect based on the recent average, and how much sooner goals would be reached. Give either percent or amount; negative means spending less.",
    schema: z.object({ category: z.string().max(80), change_percent: z.number().min(-100).max(200).optional(), change_amount: z.number().min(-1e8).max(1e8).optional() }),
    label: (a) => `What if ${a.category} changes`,
    run: async ({ userId, today }, a) => {
      const cat = await resolveCategory(userId, a.category);
      const [avg, goals] = await Promise.all([averages(userId, today), goalList(userId, today)]);
      const current = avg.byCategory.find((c) => c.categoryId === cat.id)?.average ?? 0;
      const change = Math.max(-current, a.change_amount !== undefined ? Math.round(a.change_amount * 100) : Math.round((current * (a.change_percent ?? 0)) / 100));
      const freed = -change;
      return {
        category: cat.name, months_averaged: avg.months, average_per_month: rs(current), new_per_month: rs(current + change), change_percent: a.change_percent ?? null, freed_per_month: rs(freed), freed_per_year: rs(freed * 12),
        goals: freed > 0 ? goals.filter((g) => g.remaining > 0).map((g) => ({ name: g.name, remaining: rs(g.remaining), months_at_current_pace: g.monthsAtPace, months_with_change: Math.ceil(g.remaining / (g.monthlyPace + freed)) })) : [],
      };
    },
  }),
  tool({
    name: "compare_tax_regimes",
    description: `Income tax under the old and new regimes for a salaried resident of India. Years available: ${Object.keys(TAX_YEARS).join(", ")}. Covers salary and ordinary income only, not capital gains.`,
    schema: z.object({ gross_salary: amount, year: z.enum(Object.keys(TAX_YEARS) as [string, ...string[]]).optional(), age: z.number().int().min(18).max(100).optional(), section_80c: z.number().min(0).max(1e8).optional(), own_nps: z.number().min(0).max(1e8).optional(), health_insurance_self: z.number().min(0).max(1e8).optional(), home_loan_interest: z.number().min(0).max(1e8).optional(), hra_received: z.number().min(0).max(1e8).optional(), rent_paid: z.number().min(0).max(1e8).optional(), basic_salary: z.number().min(0).max(1e10).optional(), metro: z.boolean().optional() }),
    label: (a) => `Tax comparison for ${a.year ?? LATEST_TAX_YEAR}`,
    run: async ({ today }, a) => {
      const current = financialYear(today);
      const year = a.year ?? (TAX_YEARS[current] ? current : LATEST_TAX_YEAR);
      const r = compareRegimes({ year, age: a.age ?? 30, grossSalary: a.gross_salary, otherIncome: 0, basicSalary: a.basic_salary ?? 0, hraReceived: a.hra_received ?? 0, rentPaid: a.rent_paid ?? 0, metro: a.metro ?? false, sec80C: a.section_80c ?? 0, nps80CCD1B: a.own_nps ?? 0, employerNps: 0, healthSelf: a.health_insurance_self ?? 0, healthParents: 0, parentsSenior: false, homeLoanInterest: a.home_loan_interest ?? 0 });
      const side = (x: typeof r.new) => ({ deductions: x.deductions, taxable_income: x.taxableIncome, tax_including_cess: x.total, effective_rate_percent: pc(x.effectiveRate) });
      return { financial_year: year, gross_salary: a.gross_salary, new_regime: side(r.new), old_regime: side(r.old), lower_tax: r.better, difference: r.difference, old_regime_breaks_even_at_total_deductions: r.breakEven };
    },
  }),
  tool({
    name: "explain_concept",
    description: "A checked explanation of a personal finance concept, including typical benchmark figures. Use it for general questions so that any figures have a source.",
    schema: z.object({ concept: z.enum(CONCEPT_KEYS) }),
    label: (a) => `Note: ${CONCEPTS[a.concept].title}`,
    run: async (_, a) => ({ title: CONCEPTS[a.concept].title, text: CONCEPTS[a.concept].text }),
  }),
  tool({
    name: "calculate",
    description: "Evaluates arithmetic with + - * / % and brackets. Use it for every sum, difference, share or ratio that no other tool returned. Never do arithmetic yourself.",
    schema: z.object({ expression: z.string().max(200) }),
    label: (a) => `Calculated ${a.expression}`,
    run: async (_, a) => ({ expression: a.expression, result: calculate(a.expression) }),
  }),
  tool({
    name: "suggest_budget",
    description: "Offers the user a monthly budget for a category as a card they can accept or ignore. It changes nothing by itself. Base the limit on figures from other tools.",
    schema: z.object({ category: z.string().max(80), monthly_limit: amount, reason: z.string().max(200) }),
    label: (a) => `Suggested a budget for ${a.category}`,
    run: async (ctx, a) => {
      const cat = await resolveCategory(ctx.userId, a.category);
      if (cat.kind !== "expense") throw new Error("Budgets apply to spending categories only");
      const current = (await budgetStatus(ctx.userId, monthOf(ctx.today), ctx.today)).find((b) => b.categoryId === cat.id);
      ctx.proposals.push({ type: "budget", categoryId: cat.id, category: cat.name, limit: a.monthly_limit, current: current ? rs(current.limit) : null, reason: a.reason });
      return { shown_to_user: true, category: cat.name, monthly_limit: a.monthly_limit, current_limit: current ? rs(current.limit) : null };
    },
  }),
  tool({
    name: "suggest_goal",
    description: "Offers the user a savings goal as a card they can accept or ignore. It changes nothing by itself.",
    schema: z.object({ name: z.string().min(1).max(60), target: amount, target_date: date.optional(), reason: z.string().max(200) }),
    label: (a) => `Suggested the goal ${a.name}`,
    run: async (ctx, a) => {
      if (a.target_date && a.target_date <= ctx.today) throw new Error("The target date must be in the future");
      ctx.proposals.push({ type: "goal", name: a.name, target: a.target, targetDate: a.target_date ?? null, reason: a.reason });
      return { shown_to_user: true, name: a.name, target: a.target, target_date: a.target_date ?? null };
    },
  }),
];

const byName = new Map(TOOLS.map((t) => [t.name, t]));
export const toolDefinitions = TOOLS.map((t) => {
  const { $schema: _omit, ...schema } = z.toJSONSchema(t.schema) as Record<string, unknown>;
  return { name: t.name, description: t.description, schema };
});

export interface ToolRun { name: string; label: string; ok: boolean; result: unknown }

/** Validates the arguments, runs the tool, and turns failures into a message the model can act on. */
export async function runTool(ctx: ToolContext, name: string, input: unknown): Promise<ToolRun> {
  const t = byName.get(name);
  if (!t) return { name, label: name, ok: false, result: { error: `Unknown tool ${name}` } };
  const args = t.schema.safeParse(input ?? {});
  if (!args.success) return { name, label: t.name, ok: false, result: { error: args.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") } };
  try {
    return { name, label: t.label(args.data), ok: true, result: await t.run(ctx, args.data) };
  } catch (e) {
    // Database errors carry query text, so only messages thrown by the tools themselves are passed on.
    const own = e instanceof Error && !("cause" in e && e.cause) && !("code" in e);
    return { name, label: t.label(args.data), ok: false, result: { error: own ? (e as Error).message : "This information is not available right now" } };
  }
}
export const lastMonths = (today: ISODate, n: number) => ({ from: monthStart(addMonths(monthOf(today), -n)), to: monthEnd(addMonths(monthOf(today), -1)) });
