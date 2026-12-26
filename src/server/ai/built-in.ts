import "server-only";
import { CONCEPTS } from "@/lib/ai/concepts";
import type { Topic } from "@/lib/ai/types";
import { DEFAULT_CATEGORIES } from "@/lib/categories";
import { addDays, addMonths, dayOf, daysInMonth, formatDate, formatDay, formatMonth, monthEnd, monthOf, monthStart, type ISODate, type Month } from "@/lib/dates";
import { formatWhole, parseAmount, toPaise } from "@/lib/money";
import type { ToolRun } from "./tools";

/**
 * Answers without a language model: it recognises the kind of question, calls the same tools and fills in a written
 * answer. It understands fewer phrasings than a model and says so when it does not follow.
 */
type Call = (name: string, input: unknown) => Promise<ToolRun>;
interface Reply { text: string; topic?: Topic; suggestions?: string[] }
interface Period { from: ISODate; to: ISODate; label: string }

const inr = (rupees: number) => formatWhole(toPaise(rupees));
const MONTH_NAMES = "january february march april may june july august september october november december".split(" ");
const list = (items: string[]) => items.map((i) => `- ${i}`).join("\n");
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
export const STARTERS = ["How am I doing this month?", "Where does my money go?", "Compare this month with last month", "What is due soon?"];

export function readPeriod(q: string, today: ISODate): Period | null {
  const now = monthOf(today);
  const full = (m: Month, label = formatMonth(m)): Period => ({ from: monthStart(m), to: m === now ? today : monthEnd(m), label });
  if (/\bmonth before last\b/.test(q)) return full(addMonths(now, -2));
  if (/\blast month\b|\bprevious month\b/.test(q)) return full(addMonths(now, -1));
  if (/\bthis month\b|\bso far\b/.test(q)) return full(now, "this month");
  if (/\btoday\b/.test(q)) return { from: today, to: today, label: "today" };
  if (/\byesterday\b/.test(q)) return { from: addDays(today, -1), to: addDays(today, -1), label: "yesterday" };
  if (/\b(this|last|past) week\b/.test(q)) return { from: addDays(today, -6), to: today, label: "the last 7 days" };
  const n = /\b(?:last|past) (\d{1,2}|two|three|six|twelve) months?\b/.exec(q);
  if (n) {
    const count = { two: 2, three: 3, six: 6, twelve: 12 }[n[1]] ?? Number(n[1]);
    return { from: monthStart(addMonths(now, 1 - count)), to: today, label: `the last ${plural(count, "month")}` };
  }
  if (/\b(this|last) year\b/.test(q)) {
    const y = Number(today.slice(0, 4)) - (/last year/.test(q) ? 1 : 0);
    return { from: `${y}-01-01`, to: y === Number(today.slice(0, 4)) ? today : `${y}-12-31`, label: String(y) };
  }
  const named = new RegExp(`\\b(?:in |for |of |during )(${MONTH_NAMES.map((m) => `${m}|${m.slice(0, 3)}`).join("|")})\\b(?: (\\d{4}))?`).exec(q);
  if (named) {
    const idx = MONTH_NAMES.findIndex((m) => m.startsWith(named[1].slice(0, 3))) + 1;
    let m = `${named[2] ?? today.slice(0, 4)}-${String(idx).padStart(2, "0")}`;
    if (!named[2] && m > now) m = addMonths(m, -12);
    return full(m);
  }
  return null;
}

/** A category by its own name, or by a word such as "food" or "petrol". */
export function readCategory(q: string, names: string[]): string | undefined {
  const own = names.filter((n) => q.includes(n.toLowerCase())).sort((a, b) => b.length - a.length)[0];
  if (own) return own;
  const words: Record<string, string> = { food: "Eating out", restaurants: "Eating out", "eating": "Eating out", dining: "Eating out", rent: "Rent and housing", housing: "Rent and housing", transport: "Transport and fuel", travel: "Travel", commute: "Transport and fuel", bills: "Bills and phone", loans: "Loan payments", gifts: "Family and gifts", clothes: "Shopping", grocery: "Groceries", medical: "Health" };
  for (const [w, c] of Object.entries(words)) if (new RegExp(`\\b${w}\\b`).test(q) && names.includes(c)) return c;
  return names.find((n) => { const first = n.toLowerCase().split(/ and | /)[0]; return first.length > 4 && new RegExp(`\\b${first}\\b`).test(q); });
}
const AMOUNT = /(?:₹|\brs\.?|\binr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|lakhs?|lacs?|l|crores?|cr)?\b(?!\s*(?:%|percent|years?|yrs?|months?|days?))/gi;
const amounts = (q: string) => [...q.matchAll(AMOUNT)].map((m) => parseAmount(`${m[1]}${m[2] ?? ""}`)).filter((x): x is number => x !== null && x > 0);
const percentIn = (q: string) => { const m = /(\d+(?:\.\d+)?)\s*(?:%|percent)/.exec(q); return m ? Number(m[1]) : null; };
const monthsIn = (q: string) => { const m = /(\d+(?:\.\d+)?)\s*(years?|yrs?|months?)/.exec(q); return m ? Math.round(Number(m[1]) * (/^y/.test(m[2]) ? 12 : 1)) : null; };

export async function answerBuiltIn(question: string, o: { today: ISODate; categories: string[]; previous?: Topic }, call: Call): Promise<Reply> {
  const q = question.toLowerCase().replace(/[?!]/g, " ").replace(/\s+/g, " ").trim();
  const { today } = o;
  const now = monthOf(today);
  const get = async <T>(name: string, input: unknown = {}): Promise<T> => {
    const r = await call(name, input);
    if (!r.ok) throw new Error((r.result as { error: string }).error);
    return r.result as T;
  };
  // "And the month before?" counts back from the month the last answer was about.
  const before = /\b(the )?(month before|previous month)\b(?! last)/.test(q) && o.previous?.from ? addMonths(monthOf(o.previous.from), -1) : null;
  const period: Period | null = before ? { from: monthStart(before), to: monthEnd(before), label: formatMonth(before) } : readPeriod(q, today);
  const category = readCategory(q, o.categories);
  const has = (re: RegExp) => re.test(q);
  const followUp = q.split(" ").length <= 7 && (has(/^(and|what about|how about|same|ok|then|now)\b/) || Boolean(period && q.split(" ").length <= 4) || Boolean(category && q.split(" ").length <= 3));

  const product = /\b(stocks?|shares?|mutual funds?|crypto|bitcoin|funds?|ipos?|polic(y|ies))\b/.test(q.replace(/emergency funds?/g, ""));
  if ((product && has(/\b(which|best|good|recommend|suggest|should i|worth (buying|investing)|(buy|sell) now)\b/)) || has(/\bguaranteed (returns?|profit)/))
    return { text: "I can't recommend specific stocks, funds or policies, and nobody can promise a return. I can help with what comes before that decision: how much you could set aside, whether your emergency fund is ready, and what costly debt to clear first. For product choices, speak to a SEBI-registered investment adviser.", suggestions: ["How much am I saving?", "What is my money health score?", "What is an emergency fund?"] };

  if (has(/\btax\b/) && amounts(q).length) {
    const salary = Math.max(...amounts(q));
    type Side = { taxable_income: number; tax_including_cess: number };
    const r = await get<{ financial_year: string; new_regime: Side; old_regime: Side; lower_tax: string; difference: number; old_regime_breaks_even_at_total_deductions: number | null }>("compare_tax_regimes", { gross_salary: salary });
    const be = r.old_regime_breaks_even_at_total_deductions;
    return { text: `On a salary of ${inr(salary)} for ${r.financial_year}, with only the standard deduction:\n\n${list([`New regime: **${inr(r.new_regime.tax_including_cess)}**`, `Old regime: ${inr(r.old_regime.tax_including_cess)}`])}\n\n${be ? `The old regime only becomes cheaper once your total deductions pass about ${inr(be)}.` : "Both regimes give the same result here."} Add HRA, 80C and other deductions in Plan, under Income tax, for a full comparison. This is an estimate for ordinary salary income.`, topic: { intent: "tax" }, suggestions: ["What are the old and new tax regimes?"] };
  }
  if (has(/\bemi\b|\bloan\b/) && amounts(q).length && (monthsIn(q) || percentIn(q))) {
    const principal = Math.max(...amounts(q));
    const rate = percentIn(q);
    const months = monthsIn(q);
    if (rate === null || months === null) return { text: `To work out the EMI I need the interest rate and the length of the loan, for example "EMI on ${inr(principal)} at 9% for 5 years".` };
    const r = await get<{ emi: number; total_interest: number; total_paid: number }>("calculate_loan", { principal, annual_rate_percent: rate, months });
    return { text: `The EMI is **${inr(r.emi)}** for ${plural(months, "month")} at ${rate}%.\n\nYou would pay ${inr(r.total_interest)} in interest, ${inr(r.total_paid)} in total. Plan, under Loan EMI, shows what paying a little extra each month saves.`, topic: { intent: "loan" }, suggestions: ["What is reducing balance interest?"] };
  }
  if (has(/\b(invest|sip|save|put aside|deposit)\b/) && amounts(q).length && monthsIn(q)) {
    const years = Math.max(1, Math.round(monthsIn(q)! / 12));
    const monthly = amounts(q)[0];
    if (has(/\bto (reach|get|have|save)|\bneed\b|\btarget\b|save .* in \d/) && !has(/month(ly)?\b.*(for|over)|every month/)) {
      const r = await get<{ monthly_needed: number; recent_average_left_each_month: number }>("plan_savings_target", { target: monthly, months: monthsIn(q) });
      return { text: `To save ${inr(monthly)} in ${plural(monthsIn(q)!, "month")} you need **${inr(r.monthly_needed)}** a month, before any interest.\n\n${r.recent_average_left_each_month > 0 ? `Recently you have had about ${inr(r.recent_average_left_each_month)} left each month after spending and saving.` : "Recent months have left nothing over, so this would need a cut somewhere."}`, topic: { intent: "target" }, suggestions: ["Where does my money go?", "How can I spend less?"] };
    }
    const rate = percentIn(q) ?? 8;
    const r = await get<{ invested: number; value: number; gain: number; value_in_todays_money: number; inflation_percent: number }>("project_savings", { monthly, annual_return_percent: rate, years });
    return { text: `Putting aside ${inr(monthly)} a month for ${plural(years, "year")} comes to **${inr(r.value)}** at an assumed ${rate}% a year.\n\n${list([`You put in ${inr(r.invested)}`, `Growth adds ${inr(r.gain)}`, `In today's money it is worth about ${inr(r.value_in_todays_money)}, with ${r.inflation_percent}% inflation`])}\n\nThe return is an assumption. Market-linked investments can lose value.`, topic: { intent: "projection" }, suggestions: ["What is compounding?"] };
  }
  const cutBy = percentIn(q);
  if (has(/\b(cut|reduce|lower|less|decrease|halve)\b/) && category && (cutBy || has(/halve/))) {
    type W = { category: string; average_per_month: number; freed_per_month: number; freed_per_year: number; new_per_month: number; goals: { name: string; months_at_current_pace: number | null; months_with_change: number }[] };
    const r = await get<W>("simulate_spending_change", { category, change_percent: -(cutBy ?? 50) });
    if (!r.average_per_month) return { text: `There is no ${r.category} spending in your last finished months, so there is nothing to cut there.` };
    const g = r.goals.find((x) => x.months_at_current_pace && x.months_at_current_pace > x.months_with_change);
    return { text: `Cutting ${r.category} by ${cutBy ?? 50}% frees **${inr(r.freed_per_month)}** a month, or ${inr(r.freed_per_year)} a year.\n\nThat means going from about ${inr(r.average_per_month)} to ${inr(r.new_per_month)} a month.${g ? ` Put towards ${g.name}, it would be done in ${plural(g.months_with_change, "month")} instead of ${g.months_at_current_pace}.` : ""}`, topic: { intent: "whatif", category }, suggestions: [`Show my ${r.category} spending`, "How are my goals?"] };
  }
  if (category && has(/\bbudget\b/) && has(/\b(suggest|set|recommend|create|make|what should|should|propose|how much)\b/)) {
    const r = await get<{ category: string; average_per_month: number }>("simulate_spending_change", { category, change_percent: 0 });
    const named = amounts(q)[0];
    // Without a finished month there is nothing to base a figure on, so none is made up.
    if (!named && !r.average_per_month) return { text: `There is no finished month with ${r.category} spending yet, so I have nothing to base a limit on. You can set one yourself in Budgets.`, topic: { intent: "budgets", category } };
    const limit = named ?? Math.max(100, Math.round((r.average_per_month * 0.9) / 100) * 100);
    await get("suggest_budget", { category, monthly_limit: limit, reason: r.average_per_month ? `Your recent average is ${inr(r.average_per_month)} a month` : "The amount you asked for" });
    return { text: named ? `Here is a ${r.category} budget of **${inr(limit)}** a month to confirm.${r.average_per_month ? ` You have spent about ${inr(r.average_per_month)} a month there recently.` : ""}` : `You spend about ${inr(r.average_per_month)} a month on ${r.category}. A limit of **${inr(limit)}**, a little below that, is a realistic start.`, topic: { intent: "budgets", category }, suggestions: [`Show my ${r.category} spending`, "How are my budgets?"] };
  }
  const concept = Object.entries(CONCEPTS).find(([, c]) => c.match.test(q));
  if (concept && has(/\b(what|explain|how does|how do|meaning|difference|why|tell me about|define|understand)\b/) && !has(/\b(my|i|am|do i)\b/)) {
    const r = await get<{ title: string; text: string }>("explain_concept", { concept: concept[0] });
    return { text: r.text, topic: { intent: "concept" }, suggestions: ["How am I doing this month?", "What is my money health score?"] };
  }
  if (has(/\b(afford|can i (buy|spend))\b/) && amounts(q).length) {
    const price = amounts(q)[0];
    const r = await get<{ left_to_spend: number; bills_still_due: number; safe_per_day: number; income_basis: string }>("get_month_overview");
    if (r.income_basis === "none") return { text: "I need your income to answer that. Add this month's salary, or set it up as a recurring payment, and ask again." };
    const after = await get<{ result: number }>("calculate", { expression: `${r.left_to_spend}-${price}` });
    return { text: after.result >= 0
      ? `It fits. You have ${inr(r.left_to_spend)} left this month after ${inr(r.bills_still_due)} of bills still due. Spending ${inr(price)} would leave **${inr(after.result)}** for the rest of the month.`
      : `Not from this month's money. You have ${inr(r.left_to_spend)} left after bills, so ${inr(price)} would put you **${inr(-after.result)}** over. Waiting or saving towards it as a goal would avoid that.`, topic: { intent: "overview" }, suggestions: ["What is due soon?", "How are my goals?"] };
  }

  let intent: string | undefined =
    has(/\bhealth\b.*\bscore|money health|financial health|how healthy/) ? "health"
    : has(/\b(unusual|odd|strange|anomal|suspicious|out of the ordinary)/) ? "unusual"
    : has(/\b(compare|compared|versus|vs|than last|difference|changed?|more than usual|increase|went up)\b/) ? "compare"
    : has(/\b(over ?spen\w*|over (this|budget)|why am i over)\b/) ? "over"
    : has(/\bbudgets?\b/) ? "budgets"
    : has(/\b(debts?|loans?|owe|credit card balance|pay off|avalanche|snowball)\b/) ? "debts"
    : has(/\bgoals?\b|back on track|emergency fund/) ? "goals"
    : has(/\b(due|upcoming|coming up|bills? (are|to)|subscriptions?|recurring|scheduled)\b/) ? "upcoming"
    : has(/\b(cut|reduce|save more|spend less|saving ideas|lower)\b/) ? "cut"
    : has(/\b(trend|over time|month by month|cash ?flow|last \w+ months|saving rate|savings rate|how much (am i|do i|did i) sav)/) && !category && !has(/\b(how much|spend|spent|spending) (on|at|in)\b/) ? "trend"
    : has(/\b(biggest|largest|highest|most expensive)\b/) ? "largest"
    : category || has(/\b(spend|spent|spending|expenses?|money go|breakdown|cost me|how much on|how much at)\b/) ? "spending"
    : has(/\b(income|earn(ed)?|salary|received)\b/) ? "income"
    : has(/\b(how am i|doing|overview|summary|summarise|summarize|left|this month|review|safe to spend|on track)\b/) ? "overview"
    : undefined;
  // "And last month?" keeps the subject of the previous answer and changes only what was mentioned.
  let cat = category;
  let merchant: string | undefined;
  let when = period;
  if (followUp && o.previous && (!intent || intent === "overview" || intent === "spending" || (category && !has(/compare/)))) {
    intent = ["spending", "largest", "budgets", "compare", "trend", "income", "overview"].includes(o.previous.intent) ? o.previous.intent : (intent ?? o.previous.intent);
    if (category && intent !== "largest") intent = "spending";
    cat ??= o.previous.category;
    merchant = category ? undefined : o.previous.merchant;
    if (!when && o.previous.from && o.previous.to) when = { from: o.previous.from, to: o.previous.to, label: o.previous.from === monthStart(monthOf(o.previous.from)) && o.previous.to === monthEnd(monthOf(o.previous.from)) ? formatMonth(monthOf(o.previous.from)) : `${formatDay(o.previous.from)} to ${formatDay(o.previous.to)}` };
  }
  if (intent === "spending" && !cat && !merchant) {
    const m = /\b(?:on|at|from|to) ([a-z][a-z0-9 .&'-]{2,30}?)(?= (?:this|last|in|for|during|over|so|today|yesterday)\b|$)/.exec(q);
    const known = DEFAULT_CATEGORIES.some((c) => c.match.includes(m?.[1] ?? ""));
    if (m && (known || !/^(what|my|the|things?|average|everything)/.test(m[1]))) merchant = m[1];
  }
  const p = when ?? { from: monthStart(now), to: today, label: "this month" };
  const topic: Topic = { intent: intent ?? "unknown", category: cat, merchant, from: p.from, to: p.to };

  switch (intent) {
    case "overview": {
      if (p.from !== monthStart(now) && p.from.endsWith("-01")) {
        const r = await get<{ income: number; spending: number; set_aside: number; left: number; entries: number }>("get_month_overview", { month: monthOf(p.from) });
        if (!r.entries) return { text: `There are no entries for ${p.label}.`, topic };
        return { text: `In ${p.label} you earned ${inr(r.income)}, spent ${inr(r.spending)} and set aside ${inr(r.set_aside)}. That left **${inr(r.left)}**.`, topic, suggestions: [`What did I spend on in ${formatMonth(monthOf(p.from))}?`, "How am I doing this month?"] };
      }
      type M = { income: number; income_basis: string; spending_so_far: number; bills_still_due: number; left_to_spend: number; safe_per_day: number; days_left_including_today: number };
      const r = await get<M>("get_month_overview");
      if (r.income_basis === "none") return { text: `You have spent ${inr(r.spending_so_far)} this month. I don't know your income yet, so I can't say how much is left. Add your salary as an entry or a recurring payment and I can.`, topic, suggestions: ["Where does my money go?"] };
      const budgets = await get<{ category: string; pace: string; over_by: number; projected_month_end: number }[]>("get_budgets", {});
      const bad = budgets.filter((b) => b.pace !== "within").slice(0, 3);
      return {
        text: `${r.left_to_spend >= 0 ? `You have **${inr(r.left_to_spend)}** left to spend this month, about ${inr(r.safe_per_day)} a day for ${plural(r.days_left_including_today, "day")}.` : `This month is heading **${inr(-r.left_to_spend)}** over your income.`}\n\n${list([`${inr(r.spending_so_far)} spent so far`, `${inr(r.bills_still_due)} in bills still due`, ...bad.map((b) => (b.pace === "over" ? `${b.category} is ${inr(b.over_by)} over budget` : `${b.category} is on course for ${inr(b.projected_month_end)}, above its budget`))])}${r.income_basis.startsWith("average") ? "\n\nNo income is recorded this month, so this uses your recent average." : ""}`,
        topic, suggestions: ["Where does my money go?", "What is due soon?", "Compare this month with last month"],
      };
    }
    case "spending": {
      if (cat || merchant) {
        const r = await get<{ matches: number; total_expense: number; entries: { date: string; description: string; amount: number }[] }>("search_transactions", { ...(cat ? { category: cat } : { text: merchant }), kind: "expense", from: p.from, to: p.to, sort: "largest", limit: 3 });
        const what = cat ?? merchant!;
        if (!r.matches) return { text: `I found no spending ${cat ? `in ${what}` : `matching “${what}”`} for ${p.label}.`, topic, suggestions: ["Where does my money go?"] };
        return { text: `You spent **${inr(r.total_expense)}** ${cat ? "on" : "at"} ${cat ? what.toLowerCase() : what.replace(/\b\w/g, (c) => c.toUpperCase())} ${/^(this|today|yesterday|the)/.test(p.label) ? (p.label.startsWith("the") ? `over ${p.label}` : p.label) : `in ${p.label}`}, across ${plural(r.matches, "entry").replace("entrys", "entries")}.\n\n${r.matches > 1 ? `The largest:\n${list(r.entries.map((e) => `${e.description}, ${inr(e.amount)} on ${formatDay(e.date)}`))}` : `${r.entries[0].description} on ${formatDay(r.entries[0].date)}.`}`, topic, suggestions: ["And last month?", ...(cat ? [`What if I cut ${what} by 20%?`] : []), "Where does my money go?"] };
      }
      const r = await get<{ total_spending: number; set_aside: number; categories: { name: string; type: string; total: number; percent_of_spending: number | null }[] }>("get_spending_breakdown", { from: p.from, to: p.to });
      const spend = r.categories.filter((c) => c.type !== "saving");
      if (!spend.length) return { text: `There is no spending recorded for ${p.label}.`, topic, suggestions: ["Compare this month with last month"] };
      return { text: `You spent **${inr(r.total_spending)}** ${p.label === "this month" ? "this month" : `over ${p.label}`}. Most of it went to:\n\n${list(spend.slice(0, 5).map((c) => `${c.name}: ${inr(c.total)} (${c.percent_of_spending}%)`))}${r.set_aside ? `\n\nAnother ${inr(r.set_aside)} went into savings, which is not counted as spending.` : ""}`, topic, suggestions: ["And last month?", `What did I spend on ${spend[0].name}?`, "How can I spend less?"] };
    }
    case "compare": {
      const base = when && when.from !== monthStart(now) ? monthOf(when.from) : now;
      const isNow = base === now || Boolean(when && /last month/.test(q) && has(/this month|compare|than last/));
      const m = isNow ? now : base;
      const prev = addMonths(m, -1);
      const to = isNow ? today : monthEnd(m);
      const earlierTo = isNow ? `${prev}-${String(Math.min(dayOf(today), daysInMonth(prev))).padStart(2, "0")}` : monthEnd(prev);
      const r = await get<{ spending: number; earlier_spending: number; change: number; categories: { name: string; change: number; amount: number; earlier: number }[] }>("compare_spending", { from: monthStart(m), to, earlier_from: monthStart(prev), earlier_to: earlierTo });
      if (!r.spending && !r.earlier_spending) return { text: "There is not enough spending recorded in those months to compare.", topic };
      const moved = r.categories.filter((c) => c.change !== 0).slice(0, 4);
      return { text: `You have spent ${inr(r.spending)} ${isNow ? "so far this month" : `in ${formatMonth(m)}`}, against ${inr(r.earlier_spending)} ${isNow ? "by the same day last month" : `in ${formatMonth(prev)}`}. That is **${inr(Math.abs(r.change))} ${r.change > 0 ? "more" : "less"}**.\n\nBiggest changes:\n${list(moved.map((c) => `${c.name}: ${c.change > 0 ? "up" : "down"} ${inr(Math.abs(c.change))}, from ${inr(c.earlier)} to ${inr(c.amount)}`))}`, topic: { ...topic, from: monthStart(m), to }, suggestions: [...(moved[0] ? [`What did I spend on ${moved[0].name}?`] : []), "Show me my unusual spending"] };
    }
    case "unusual": {
      const from = when?.from ?? monthStart(addMonths(now, -1));
      const r = await get<{ date: string; description: string; category: string; amount: number; typical_for_category: number }[]>("find_unusual_spending", { from, to: p.to });
      return { text: r.length ? `These stand out from what you normally spend:\n\n${list(r.slice(0, 5).map((u) => `${u.description}: **${inr(u.amount)}** on ${formatDay(u.date)}. A typical ${u.category.toLowerCase()} entry is ${inr(u.typical_for_category)}`))}\n\nUnusual does not mean wrong. If you don't recognise one, check it with your bank.` : `Nothing stands out since ${formatDate(from)}. Each entry is close to what is normal for its category, or there is too little history to judge.`, topic, suggestions: ["Compare this month with last month", "How are my budgets?"] };
    }
    case "over":
    case "budgets": {
      type B = { category: string; limit: number; spent: number; left: number; over_by: number; pace: string; projected_month_end: number };
      const m = when && when.from !== monthStart(now) ? monthOf(when.from) : undefined;
      const r = await get<B[]>("get_budgets", m ? { month: m } : {});
      if (!r.length) return { text: "You have no budgets yet. Add one from Budgets; starting with your two largest flexible categories is enough.", topic, suggestions: ["Where does my money go?"] };
      const one = cat ? r.filter((b) => b.category === cat) : [];
      const show = (one.length ? one : r).map((b) => b.pace === "over" ? `${b.category}: ${inr(b.over_by)} over the ${inr(b.limit)} limit` : b.pace === "ahead" ? `${b.category}: ${inr(b.left)} left, but heading for ${inr(b.projected_month_end)} against ${inr(b.limit)}` : `${b.category}: ${inr(b.left)} left of ${inr(b.limit)}`);
      const n = r.filter((b) => b.pace === "over").length;
      const ahead = r.filter((b) => b.pace === "ahead").length;
      return { text: `${n ? `${n} of ${plural(r.length, "budget")} ${n === 1 ? "is" : "are"} over.` : ahead ? `No budget is over yet, but ${ahead} ${ahead === 1 ? "is" : "are"} on course to go over.` : `All ${plural(r.length, "budget")} are on track.`}\n\n${list(show)}`, topic, suggestions: [...(r[0] ? [`What did I spend on ${(r.find((b) => b.pace !== "within") ?? r[0]).category}?`] : []), "How can I spend less?"] };
    }
    case "goals": {
      const r = await get<{ name: string; target: number; saved: number; remaining: number; needed_per_month: number | null; recent_pace_per_month: number; status: string; target_date: string | null }[]>("get_goals");
      if (!r.length) return { text: "You have no goals yet. An emergency fund is a sensible first one. Create it under Goals.", topic, suggestions: ["What is an emergency fund?"] };
      return { text: list(r.map((g) => g.status === "reached" ? `**${g.name}** is fully funded at ${inr(g.saved)}` : `**${g.name}**: ${inr(g.saved)} of ${inr(g.target)}. ${g.needed_per_month === null ? `${inr(g.remaining)} to go, with no date set` : g.status === "behind" ? `Needs ${inr(g.needed_per_month)} a month; recent pace is ${inr(g.recent_pace_per_month)}` : g.status === "overdue" ? `The date has passed with ${inr(g.remaining)} to go` : `On track at ${inr(g.needed_per_month)} a month`}`)), topic, suggestions: ["How can I spend less?", "How am I doing this month?"] };
    }
    case "upcoming": {
      const r = await get<{ total_out: number; payments: { date: string; description: string; amount: number; kind: string }[] }>("get_upcoming_payments", { days: 30 });
      const out = r.payments.filter((x) => x.kind === "expense");
      return { text: out.length ? `**${inr(r.total_out)}** is due in the next 30 days:\n\n${list(out.slice(0, 8).map((u) => `${formatDay(u.date)}: ${u.description}, ${inr(u.amount)}`))}` : "Nothing is scheduled for the next 30 days. Add rent, EMIs and subscriptions under Recurring so they are counted before you spend.", topic, suggestions: ["How am I doing this month?"] };
    }
    case "health": {
      const r = await get<{ overall: number | null; dimensions: { label: string; score: number | null; detail: string; next: string | null }[] }>("get_health_score");
      const known = r.dimensions.filter((d) => d.score !== null).sort((a, b) => a.score! - b.score!);
      const next = known.find((d) => d.next);
      return { text: `${r.overall === null ? "There is not enough information for an overall score yet." : `Your money health score is **${r.overall} out of 100**.`}\n\n${list(r.dimensions.map((d) => `${d.label}: ${d.score === null ? "not known. " : `${d.score}. `}${d.detail}`))}${next ? `\n\nStart with ${next.label.toLowerCase()}. ${next.next}.` : ""}`, topic, suggestions: ["How can I spend less?", "How are my goals?"] };
    }
    case "debts": {
      const extra = amounts(q)[0] ?? 0;
      type P = { months: number; total_interest: number; cleared_in_order: { name: string }[] } | string;
      const r = await get<{ debts: { name: string; balance: number; annualRate: number }[]; total_owed: number; minimum_only: P; highest_rate_first: P; interest_saved_by_extra: number | null }>("plan_debt_payoff", extra ? { extra_per_month: extra } : {});
      if (!r.debts.length) return { text: "You have no debts recorded. If you have a loan or a card balance, add it under Plan, in Debt payoff.", topic, suggestions: ["How are my goals?"] };
      const f = r.highest_rate_first;
      return { text: `You owe **${inr(r.total_owed)}** across ${plural(r.debts.length, "debt")}.\n\n${list(r.debts.map((d) => `${d.name}: ${inr(d.balance)} at ${d.annualRate}%`))}\n\n${typeof f === "string" ? `${f}. The monthly payments need to go up.` : `Paying the highest rate first${extra ? `, with ${inr(extra)} extra a month,` : ""} clears everything in ${plural(f.months, "month")} with ${inr(f.total_interest)} in interest.${extra && r.interest_saved_by_extra ? ` The extra payment saves ${inr(r.interest_saved_by_extra)}.` : ""} Start with ${f.cleared_in_order.length ? r.debts[0].name : "the first one"}.`}`, topic, suggestions: extra ? ["How can I spend less?"] : ["What if I pay ₹5,000 extra on my debts?", "Explain avalanche and snowball"] };
    }
    case "cut": {
      const w = { from: monthStart(addMonths(now, -3)), to: monthEnd(addMonths(now, -1)) };
      const r = await get<{ categories: { name: string; type: string; total: number }[] }>("get_spending_breakdown", w);
      const wants = r.categories.filter((c) => c.type === "want").slice(0, 3);
      if (!wants.length) return { text: "I need at least one finished month of spending to suggest where to cut.", topic };
      const sims = await Promise.all(wants.map((c) => get<{ category: string; average_per_month: number; freed_per_month: number; freed_per_year: number }>("simulate_spending_change", { category: c.name, change_percent: -20 })));
      const top = sims[0];
      const limit = Math.round((top.average_per_month - top.freed_per_month) / 100) * 100;
      if (limit > 0) await get("suggest_budget", { category: top.category, monthly_limit: limit, reason: `About 20% below your recent average of ${inr(top.average_per_month)}` });
      return { text: `Your largest flexible categories are the easiest place to start. A 20% cut in each would free:\n\n${list(sims.map((s) => `${s.category}: **${inr(s.freed_per_month)}** a month, from an average of ${inr(s.average_per_month)}`))}\n\nPick one. ${top.category} alone adds up to ${inr(top.freed_per_year)} a year.`, topic, suggestions: [`What did I spend on ${top.category}?`, "How are my budgets?"] };
    }
    case "trend": {
      const n = Math.min(12, Math.max(3, Number(/(\d+) months/.exec(q)?.[1] ?? 6)));
      const r = (await get<{ month: string; finished: boolean; income: number; spending: number; savings_rate_percent: number | null }[]>("get_cash_flow", { months: n })).filter((m) => m.income || m.spending);
      if (r.length < 2) return { text: "There is too little history to show a trend yet. It needs at least two months of entries.", topic };
      return { text: `Month by month:\n\n${list(r.map((m) => `${formatMonth(m.month)}${m.finished ? "" : " so far"}: earned ${inr(m.income)}, spent ${inr(m.spending)}${m.savings_rate_percent !== null ? `, kept ${m.savings_rate_percent}%` : ""}`))}`, topic, suggestions: ["Compare this month with last month", "How can I spend less?"] };
    }
    case "largest": {
      const r = await get<{ matches: number; entries: { date: string; description: string; amount: number; category: string }[] }>("search_transactions", { kind: "expense", ...(cat ? { category: cat } : {}), from: p.from, to: p.to, sort: "largest", limit: 5 });
      return { text: r.matches ? `Your largest payments ${p.label === "this month" ? "this month" : `over ${p.label}`}:\n\n${list(r.entries.map((e) => `${e.description}: **${inr(e.amount)}** on ${formatDay(e.date)}, ${e.category}`))}` : `No spending is recorded for ${p.label}.`, topic, suggestions: ["And last month?", "Show me my unusual spending"] };
    }
    case "income": {
      const r = await get<{ matches: number; total_income: number; entries: { date: string; description: string; amount: number }[] }>("search_transactions", { kind: "income", from: p.from, to: p.to, sort: "largest", limit: 5 });
      return { text: r.matches ? `You received **${inr(r.total_income)}** ${p.label === "this month" ? "this month" : `over ${p.label}`}:\n\n${list(r.entries.map((e) => `${e.description}: ${inr(e.amount)} on ${formatDay(e.date)}`))}` : `No income is recorded for ${p.label}.`, topic, suggestions: ["And last month?", "How am I doing this month?"] };
    }
  }
  if (concept) {
    const r = await get<{ text: string }>("explain_concept", { concept: concept[0] });
    return { text: r.text, topic: { intent: "concept" }, suggestions: ["How am I doing this month?"] };
  }
  return { text: "I didn't follow that. I can answer questions about your spending, budgets, bills, goals and debts, work out loans, savings and tax, and explain common money terms. Try one of these.", suggestions: STARTERS };
}
