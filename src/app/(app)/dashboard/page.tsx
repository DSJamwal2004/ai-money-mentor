import { ArrowRight, CircleCheck, Eye, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CategoryIcon, Empty, Meter, PageHead, Tag } from "@/components/bits";
import { FlowChart, MonthLine } from "@/components/charts";
import { AddEntryButton } from "@/components/entry-form";
import { buttonClass } from "@/components/button-class";
import { addDays, dayOf, formatDay, formatMonth, formatMonthShort, monthOf, monthStart } from "@/lib/dates";
import { formatINR, formatWhole } from "@/lib/money";
import { byCategory, cashFlow, goalList, hasEntries, health, outlook } from "@/server/analytics";
import { insights } from "@/server/insights";
import { open } from "@/server/open";
import { listRecurring, upcomingFrom } from "@/server/recurring";
import { listTransactions } from "@/server/transactions";

export const metadata: Metadata = { title: "Overview" };

export default async function Dashboard() {
  const { userId, today, user } = await open();
  const month = monthOf(today);
  if (!(await hasEntries(userId))) return <Welcome name={user.name} />;
  const [o, cats, flow, goals, notes, score, recent, rules] = await Promise.all([
    outlook(userId, today), byCategory(userId, monthStart(month), today), cashFlow(userId, 6, month), goalList(userId, today), insights(userId, today), health(userId, today), listTransactions(userId, {}, 1, 7), listRecurring(userId),
  ]);
  const spending = cats.filter((c) => c.group !== "saving");
  const shown = spending.slice(0, 6);
  const rest = spending.slice(6).reduce((s, c) => s + c.total, 0);
  const day = dayOf(today);
  // From today on, add each scheduled bill on its date. No guess is made about other spending.
  const line = o.line.map((p) => ({ ...p, due: p.day < day ? null : o.spent + o.upcoming.filter((u) => u.kind === "expense" && u.group !== "saving" && dayOf(u.date) <= p.day).reduce((s, u) => s + u.amountPaise, 0) }));
  const known = o.incomeBasis !== "none";
  const next = upcomingFrom(rules, today, addDays(today, 30)).slice(0, 4);

  return (
    <>
      <PageHead title={formatMonth(month)}><Link href="/entries?import=1" className={buttonClass("quiet")}>Import a statement</Link></PageHead>

      <section aria-label="This month" className="on-hero grid gap-6 rounded-[20px] bg-hero p-5 text-white sm:p-7 lg:grid-cols-[290px_minmax(0,1fr)] lg:gap-9">
        <div className="flex flex-col">
          {known ? (
            <>
              <p className="text-hero-soft">{o.left >= 0 ? "Left to spend" : "Over this month’s income"}</p>
              <p className="wide mt-1 text-5xl font-bold tracking-tight">{formatWhole(Math.abs(o.left))}</p>
              <p className="mt-3 max-w-[34ch]">{o.left >= 0 ? <>That is <strong className="font-semibold">{formatWhole(o.perDay)} a day</strong> for {o.daysLeft} {o.daysLeft === 1 ? "day" : "days"}, with every scheduled bill already set aside.</> : "Spending and scheduled bills add up to more than you have coming in."}</p>
            </>
          ) : (
            <>
              <p className="text-hero-soft">Spent this month</p>
              <p className="wide mt-1 text-5xl font-bold tracking-tight">{formatWhole(o.spent)}</p>
              <p className="mt-3 max-w-[34ch]">Add your income to see how much is left to spend.</p>
            </>
          )}
          <dl className="num mt-6 grid gap-2 lg:mt-auto lg:pt-6">
            {[[o.incomeBasis === "average" ? "Income (recent average)" : "Income", o.income], ["Spent", o.spent], ["Set aside", o.saved + o.savingDue], ["Bills still due", o.billsDue]].map(([k, v]) => (
              <div key={k as string} className="flex justify-between border-t border-white/15 pt-2"><dt className="text-hero-soft">{k}</dt><dd className="font-medium">{formatWhole(v as number)}</dd></div>
            ))}
          </dl>
        </div>
        <MonthLine data={line} today={day} days={o.days} available={known ? o.available : null} />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section aria-labelledby="where" className="panel p-5 sm:p-6">
          <h2 id="where">Where it went</h2>
          {shown.length ? (
            <ul className="mt-4 space-y-3.5">
              {[...shown.map((c) => ({ key: c.categoryId, name: c.name, total: c.total, href: `/entries?category=${c.categoryId}&from=${monthStart(month)}` })), ...(rest ? [{ key: "rest", name: `${spending.length - 6} more`, total: rest, href: `/entries?kind=expense&from=${monthStart(month)}` }] : [])].map((c) => (
                <li key={c.key}>
                  <Link href={c.href} className="group block">
                    <span className="flex justify-between gap-3"><span className="group-hover:underline group-hover:underline-offset-4">{c.name}</span><span className="num font-medium">{formatWhole(c.total)}</span></span>
                    <span className="mt-1.5 block h-2.5"><span className="animate-rise block h-full origin-left rounded-r-[4px] bg-spend" style={{ width: `${Math.max(1, (c.total / Math.max(shown[0].total, rest)) * 100)}%` }} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-muted">Nothing spent yet this month.</p>}
        </section>

        <section aria-labelledby="notes" className="panel p-5 sm:p-6">
          <h2 id="notes">Worth a look</h2>
          {notes.length ? (
            <ul className="mt-2 divide-y">
              {notes.slice(0, 4).map((n) => {
                const Icon = n.tone === "alert" ? TriangleAlert : n.tone === "watch" ? Eye : CircleCheck;
                return (
                  <li key={n.id} className="flex gap-3 py-3.5">
                    <Icon size={20} aria-hidden className={`mt-0.5 shrink-0 ${n.tone === "alert" ? "text-bad" : n.tone === "watch" ? "text-warn" : "text-good"}`} />
                    <div>
                      <p className="font-medium leading-snug">{n.title}</p>
                      <p className="mt-0.5 text-muted">{n.detail}</p>
                      <Link href={`/mentor?ask=${encodeURIComponent(n.ask)}`} className="mt-1 inline-flex min-h-8 items-center font-medium text-brand underline-offset-4 hover:underline">Ask the mentor</Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <p className="mt-3 text-muted">Nothing needs your attention. Budgets, goals and spending all look normal.</p>}
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section aria-labelledby="flow" className="panel p-5 sm:p-6">
          <h2 id="flow" className="mb-3">Six months of income and spending</h2>
          <FlowChart data={flow.map((f) => ({ label: formatMonthShort(f.month), income: f.income, spending: f.spending }))} />
        </section>
        <section aria-labelledby="score" className="panel p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-3"><h2 id="score">Money health</h2>{score.overall !== null && <p><span className="wide text-3xl font-bold">{score.overall}</span><span className="text-muted"> of 100</span></p>}</div>
          <ul className="mt-4 space-y-3.5">
            {score.dimensions.map((d) => (
              <li key={d.key}>
                <div className="mb-1.5 flex justify-between gap-3"><span className="font-medium">{d.label}</span><span className="text-right text-muted">{d.detail}</span></div>
                {d.score !== null && <Meter percent={d.score} tone={d.score >= 75 ? "good" : d.score >= 40 ? "warn" : "bad"} label={`${d.label} score`} />}
              </li>
            ))}
          </ul>
          {score.overall === null && <p className="mt-4 text-muted">An overall score needs at least three of these. <Link href="/settings" className="font-medium text-brand underline underline-offset-4">Fill in your profile</Link></p>}
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section aria-labelledby="recent" className="panel p-5 sm:p-6">
          <SectionLink id="recent" title="Latest entries" href="/entries" />
          <ul className="mt-2 divide-y">{recent.items.map((t) => <li key={t.id} className="flex items-center gap-3 py-2.5"><CategoryIcon name={t.icon} /><span className="min-w-0 flex-1"><span className="block truncate">{t.description}</span><span className="block text-sm text-muted">{formatDay(t.occurredOn)}</span></span><span className={`num font-medium ${t.kind === "income" ? "text-good" : ""}`}>{t.kind === "income" ? "+" : ""}{formatINR(t.amountPaise)}</span></li>)}</ul>
        </section>
        <div className="grid content-start gap-6">
        <section aria-labelledby="due" className="panel p-5 sm:p-6">
          <SectionLink id="due" title="Next 30 days" href="/recurring" />
          {next.length ? <ul className="mt-2 divide-y">{next.map((u) => <li key={u.ruleId + u.date} className="flex items-center gap-3 py-2.5"><CategoryIcon name={u.icon} /><span className="min-w-0 flex-1"><span className="block truncate">{u.description}</span><span className="block text-sm text-muted">{formatDay(u.date)}</span></span><span className={`num font-medium ${u.kind === "income" ? "text-good" : ""}`}>{u.kind === "income" ? "+" : ""}{formatWhole(u.amountPaise)}</span></li>)}</ul> : <p className="mt-3 text-muted">Nothing is scheduled. Add rent, EMIs and subscriptions to see them here.</p>}
        </section>
        <section aria-labelledby="goals" className="panel p-5 sm:p-6">
          <SectionLink id="goals" title="Goals" href="/goals" />
          {goals.length ? <ul className="mt-3 space-y-5">{goals.slice(0, 3).map((g) => <li key={g.id}><div className="mb-2 flex items-center justify-between gap-2"><span className="font-medium">{g.name}</span>{g.status === "behind" ? <Tag tone="warn">Behind</Tag> : g.status === "reached" ? <Tag tone="good">Reached</Tag> : g.status === "on_track" ? <Tag tone="good">On track</Tag> : null}</div><Meter percent={g.percent} label={`${g.name} progress`} /><p className="num mt-1.5 text-sm text-muted">{formatWhole(g.saved)} of {formatWhole(g.targetPaise)}</p></li>)}</ul> : <p className="mt-3 text-muted">No goals yet. An emergency fund is a good first one.</p>}
        </section>
        </div>
      </div>
    </>
  );
}

function SectionLink({ id, title, href }: { id: string; title: string; href: string }) {
  return <div className="flex items-center justify-between"><h2 id={id}>{title}</h2><Link href={href} aria-label={`${title}: see all`} className="-mr-2 inline-flex size-9 items-center justify-center rounded-lg text-muted hover:bg-tint hover:text-ink"><ArrowRight size={18} aria-hidden /></Link></div>;
}

function Welcome({ name }: { name: string }) {
  return (
    <>
      <PageHead title={`Welcome, ${name}`} />
      <div className="panel">
        <Empty title="Start with what you already have" action={<><Link href="/entries?import=1" className={buttonClass()}>Import a bank statement</Link><AddEntryButton kind="quiet" /></>}>
          Import a CSV statement to see the last few months at once, or add entries one at a time. Your overview, budgets and mentor all work from these records.
        </Empty>
        <ol className="grid border-t sm:grid-cols-3 sm:divide-x max-sm:divide-y">
          {[["/recurring", "Add rent, salary and EMIs", "They post themselves each month and count before you spend."], ["/budgets", "Set two budgets", "Pick the flexible categories you spend most on."], ["/settings", "Fill in your profile", "Savings and insurance complete your money health score."]].map(([href, t, d]) => (
            <li key={href}><Link href={href} className="block h-full p-6 hover:bg-sunken"><h3>{t}</h3><p className="mt-1 text-muted">{d}</p></Link></li>
          ))}
        </ol>
      </div>
    </>
  );
}
