"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { compound, monthlyForTarget, monthsToTarget, project, retirement } from "@/lib/finance/growth";
import { amortise, prepaymentEffect } from "@/lib/finance/loan";
import { toPaise } from "@/lib/money";
import type { DebtItem } from "@/server/analytics";
import { PageHead } from "./bits";
import { TrendChart } from "./charts";
import { DebtTool } from "./plan-debts";
import { Facts as FactList, inr, Note, Range, Result, span, ToolLayout, type Facts } from "./plan-kit";
import { TaxTool } from "./plan-tax";
import { TOOLS, type ToolKey } from "./plan-tools";
import { Button, MoneyField, Segmented } from "./ui";

export function PlanView({ tool, facts, debts }: { tool: ToolKey; facts: Facts; debts: DebtItem[] }) {
  const tabs = useRef<HTMLUListElement>(null);
  // On a phone the row scrolls sideways; keep the open tool visible.
  useEffect(() => { tabs.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" }); }, [tool]);
  return (
    <>
      <PageHead title="Plan" />
      <nav aria-label="Planning tools" className="-mx-4 mb-5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <ul ref={tabs} className="flex w-max min-w-full gap-1 border-b">{TOOLS.map(([k, label]) => <li key={k}><Link href={`/plan?tool=${k}`} scroll={false} aria-current={k === tool ? "page" : undefined} className="-mb-px flex min-h-11 items-center border-b-2 border-transparent px-3 font-medium text-muted transition-colors hover:text-ink aria-[current=page]:border-marigold aria-[current=page]:text-ink">{label}</Link></li>)}</ul>
      </nav>
      {tool === "what-if" && <WhatIf f={facts} />}
      {tool === "loan" && <Loan />}
      {tool === "savings" && <Savings f={facts} />}
      {tool === "target" && <Target f={facts} />}
      {tool === "debts" && <DebtTool debts={debts} />}
      {tool === "retirement" && <Retirement f={facts} />}
      {tool === "tax" && <TaxTool income={facts.income} age={facts.age} />}
      <Note>These are estimates for learning and planning, based on the numbers you enter. Real returns, rates and tax rules change, and returns are never guaranteed. This is not financial advice.</Note>
    </>
  );
}

function WhatIf({ f }: { f: Facts }) {
  const [extra, setExtra] = useState(0);
  const [cuts, setCuts] = useState<Record<string, number>>({});
  if (!f.months || !f.income) return <div className="panel p-6"><h2>What if needs a month of records</h2><p className="mt-2 max-w-[60ch] text-muted">This tool starts from your real averages, so it needs at least one finished month with income and spending. <Link href="/entries?import=1" className="font-medium text-brand underline underline-offset-4">Import a statement</Link> to fill that in.</p></div>;
  const list = f.categories.slice(0, 7);
  const cut = list.reduce((s, c) => s + c.average - (cuts[c.id] ?? c.average), 0);
  const gain = extra + cut;
  const before = f.income - f.spending;
  const after = before + gain;
  const data = Array.from({ length: 13 }, (_, m) => ({ month: m, now: toPaise(f.liquid + before * m), changed: toPaise(f.liquid + after * m) }));
  return (
    <ToolLayout inputs={<>
      <p className="text-muted">Starting from your average over {f.months === 1 ? "the last month" : `the last ${f.months} months`}. Move anything to see the effect.</p>
      <Range label="Extra income a month" value={extra} onChange={setExtra} min={0} max={Math.max(50_000, Math.round(f.income / 1000) * 1000)} step={500} unit="₹" />
      {list.map((c) => <Range key={c.id} label={c.name} value={cuts[c.id] ?? c.average} onChange={(n) => setCuts({ ...cuts, [c.id]: n })} min={0} max={Math.max(1000, c.average * 2)} step={c.average > 5000 ? 100 : 10} unit="₹" />)}
      {gain !== 0 || extra ? <Button kind="quiet" onClick={() => { setExtra(0); setCuts({}); }}>Reset</Button> : null}
    </>}>
      <Result label="Left over each month" value={inr(after)}>{gain === 0 ? <p>This is your current average: {inr(f.income)} in and {inr(f.spending)} spent.</p> : <p>That is <strong className="font-semibold">{inr(Math.abs(gain))} {gain > 0 ? "more" : "less"} a month</strong> than now, or {inr(Math.abs(gain) * 12)} over a year.</p>}</Result>
      <TrendChart caption="Savings over the next 12 months, now and with the changes" first="Month" x="month" format={(m) => `Month ${m}`} data={data} series={gain === 0 ? [{ key: "changed", name: "Savings", color: "var(--income)" }] : [{ key: "changed", name: "With these changes", color: "var(--income)" }, { key: "now", name: "As now", color: "var(--spend)" }]} />
      {f.goals.length > 0 && <><h2 className="mt-7">{gain > 0 ? "If all of the difference went to one goal" : "Goals at the current pace"}</h2><FactList items={f.goals.map((g) => { const at = (p: number) => (p > 0 ? span(Math.ceil(g.remaining / p)) : "no end date"); return [g.name, gain > 0 ? `${at(g.pace + gain)}, now ${at(g.pace)}` : at(g.pace)]; })} /></>}
      <Note>Assumes the same income and spending every month, starting from the savings in your profile, without interest. Money you already set aside ({inr(f.saved)} a month) is part of what is left over.</Note>
    </ToolLayout>
  );
}

function Loan() {
  const [p, setP] = useState<number | null>(3_000_000);
  const [rate, setRate] = useState(8.5);
  const [years, setYears] = useState(20);
  const [extra, setExtra] = useState<number | null>(null);
  const input = { principal: p ?? 0, annualRate: rate, months: Math.round(years * 12) };
  const base = amortise(input);
  const fx = extra ? prepaymentEffect(input, extra) : null;
  const n = base.years.length;
  const data = [{ year: 0, base: toPaise(input.principal), faster: toPaise(input.principal) }, ...base.years.map((y, i) => ({ year: i + 1, base: toPaise(y.balance), faster: toPaise(fx?.faster.years[i]?.balance ?? 0) }))];
  return (
    <ToolLayout inputs={<>
      <MoneyField label="Loan amount" value={p} onChange={setP} />
      <Range label="Interest rate" value={rate} onChange={setRate} min={0} max={36} step={0.05} unit="%" />
      <Range label="Length" value={years} onChange={setYears} min={1} max={30} step={1} unit="years" />
      <MoneyField label="Extra payment a month (optional)" value={extra} onChange={setExtra} />
    </>}>
      {!p ? <p className="text-muted">Enter a loan amount to see the EMI.</p> : <>
        <Result label="EMI" value={inr(base.emi)}>{fx ? <p>Paying {inr(extra!)} more each month clears the loan <strong className="font-semibold">{span(fx.monthsSaved)} sooner</strong> and saves {inr(fx.interestSaved)} in interest.</p> : <p>Interest adds {inr(base.totalInterest)} to the {inr(p)} you borrow, so you repay {inr(base.totalPaid)} in all.</p>}</Result>
        <TrendChart caption="Loan balance by year" first="Year" x="year" format={(y) => `Year ${y}`} data={data} series={[{ key: "base", name: fx ? "Balance, EMI only" : "Balance", color: "var(--income)" }, ...(fx ? [{ key: "faster", name: "Balance with extra payments", color: "var(--spend)" }] : [])]} />
        <FactList items={[["Total interest", inr(fx ? fx.faster.totalInterest : base.totalInterest)], ["Paid off in", span(fx ? fx.faster.months : base.months)], [`Interest in year 1`, inr(base.years[0].interest)], ...(n > 1 ? [[`Interest in year ${n}`, inr(base.years[n - 1].interest)] as [string, string]] : [])]} />
        <Note>Reducing balance, monthly payments, fixed rate. Processing fees, insurance and prepayment charges are not included.</Note>
      </>}
    </ToolLayout>
  );
}

function Savings({ f }: { f: Facts }) {
  const [mode, setMode] = useState<"monthly" | "deposit">("monthly");
  const [initial, setInitial] = useState<number | null>(null);
  const [monthly, setMonthly] = useState<number | null>(Math.max(1000, Math.round((f.saved || f.income * 0.2 || 5000) / 500) * 500));
  const [rate, setRate] = useState(8);
  const [years, setYears] = useState(10);
  const [step, setStep] = useState(0);
  const [times, setTimes] = useState("4");
  const [deposit, setDeposit] = useState<number | null>(100_000);
  const g = project({ initial: initial ?? 0, monthly: monthly ?? 0, annualPercent: rate, years, stepUpPercent: step });
  const low = project({ initial: initial ?? 0, monthly: monthly ?? 0, annualPercent: Math.max(0, rate - 3), years, stepUpPercent: step });
  const fd = compound(deposit ?? 0, rate, years, Number(times));
  const monthlyMode = mode === "monthly";
  const data = monthlyMode ? g.points.map((p) => ({ year: p.year, value: toPaise(p.value), invested: toPaise(p.invested) })) : Array.from({ length: years + 1 }, (_, y) => ({ year: y, value: toPaise(compound(deposit ?? 0, rate, y, Number(times))), invested: toPaise(deposit ?? 0) }));
  return (
    <ToolLayout inputs={<>
      <Segmented label="Kind of saving" value={mode} options={[["monthly", "Every month"], ["deposit", "One deposit"]]} onChange={setMode} />
      {monthlyMode ? <>
        <MoneyField label="Amount a month" value={monthly} onChange={setMonthly} />
        <MoneyField label="Already saved (optional)" value={initial} onChange={setInitial} />
        <Range label="Raise it each year by" value={step} onChange={setStep} min={0} max={25} step={1} unit="%" />
      </> : <>
        <MoneyField label="Amount" value={deposit} onChange={setDeposit} />
        <div><p className="mb-1 font-medium">Interest is added</p><Segmented label="Interest is added" value={times} options={[["12", "Monthly"], ["4", "Quarterly"], ["1", "Yearly"]]} onChange={setTimes} /></div>
      </>}
      <Range label={monthlyMode ? "Assumed yearly return" : "Yearly interest rate"} value={rate} onChange={setRate} min={0} max={15} step={0.1} unit="%" />
      <Range label="Years" value={years} onChange={setYears} min={1} max={40} step={1} />
    </>}>
      <Result label={`After ${years} ${years === 1 ? "year" : "years"}`} value={inr(monthlyMode ? g.value : fd)}><p>{monthlyMode ? <>You put in {inr(g.invested)}; growth adds {inr(g.gain)}. {rate >= 3 && <>If returns are 3 points lower, the total is {inr(low.value)}.</>}</> : <>Interest adds {inr(fd - (deposit ?? 0))} to your {inr(deposit ?? 0)}, before tax.</>}</p></Result>
      <TrendChart caption="Value and amount put in, by year" first="Year" x="year" format={(y) => `Year ${y}`} data={data} series={[{ key: "value", name: "Value", color: "var(--income)" }, { key: "invested", name: "Amount put in", color: "var(--spend)" }]} />
      <Note>{monthlyMode ? "The return is treated as the true yearly rate, so results are a little lower than calculators that divide it by 12. Market returns vary from year to year and can be negative." : "Banks in India usually add interest to fixed deposits every quarter. TDS and tax on interest are not included."}</Note>
    </ToolLayout>
  );
}

function Target({ f }: { f: Facts }) {
  const [target, setTarget] = useState<number | null>(500_000);
  const [saved, setSaved] = useState<number | null>(null);
  const [years, setYears] = useState(3);
  const [rate, setRate] = useState(6);
  const need = monthlyForTarget(target ?? 0, saved ?? 0, rate, years * 12);
  const pace = Math.max(0, f.income - f.spending);
  const at = pace > 0 ? monthsToTarget(target ?? 0, saved ?? 0, rate, pace) : null;
  const g = project({ initial: saved ?? 0, monthly: need, annualPercent: rate, years });
  return (
    <ToolLayout inputs={<>
      <MoneyField label="Target" value={target} onChange={setTarget} />
      <MoneyField label="Already saved (optional)" value={saved} onChange={setSaved} />
      <Range label="Years" value={years} onChange={setYears} min={1} max={30} step={1} />
      <Range label="Assumed yearly return" value={rate} onChange={setRate} min={0} max={15} step={0.1} unit="%" />
    </>}>
      {!target ? <p className="text-muted">Enter a target to see the monthly amount.</p> : <>
        <Result label="Save each month" value={inr(Math.ceil(need))}><p>{need === 0 ? "What you have saved already grows to the target." : <>{pace > 0 && (need <= pace ? <>You have about {inr(pace)} left over in an average month, so this fits.</> : <>You have about {inr(pace)} left over in an average month, which is {inr(need - pace)} short.{at !== null && <> Saving all of it reaches the target in {span(at)}.</>}</>)}</>}</p></Result>
        <TrendChart caption="Path to the target" first="Year" x="year" format={(y) => `Year ${y}`} reference={{ value: toPaise(target), label: "Target" }} data={g.points.map((p) => ({ year: p.year, value: toPaise(p.value) }))} series={[{ key: "value", name: "Saved", color: "var(--income)" }]} />
        <Note>For money you need within about three years, a rate close to a savings account or fixed deposit is a safer assumption than a market return.</Note>
      </>}
    </ToolLayout>
  );
}

function Retirement({ f }: { f: Facts }) {
  const [age, setAge] = useState(f.age ?? 30);
  const [stop, setStop] = useState(60);
  const [until, setUntil] = useState(85);
  const [spend, setSpend] = useState<number | null>(Math.round((f.spending || 40_000) / 500) * 500);
  const [saved, setSaved] = useState<number | null>(f.investments || null);
  const [monthly, setMonthly] = useState<number | null>(Math.round((f.saved || 10_000) / 500) * 500);
  const [before, setBefore] = useState(10);
  const [after, setAfter] = useState(7);
  const [inflation, setInflation] = useState(6);
  const end = Math.max(until, stop + 1);
  const from = Math.min(age, stop);
  const r = retirement({ age: from, retireAge: stop, lifeExpectancy: end, monthlyExpenses: spend ?? 0, saved: saved ?? 0, monthlyInvestment: monthly ?? 0, returnBefore: before, returnAfter: after, inflation });
  return (
    <ToolLayout inputs={<>
      <Range label="Your age" value={age} onChange={setAge} min={18} max={75} step={1} />
      <Range label="Stop working at" value={stop} onChange={setStop} min={35} max={75} step={1} />
      <Range label="Plan until age" value={until} onChange={setUntil} min={60} max={100} step={1} />
      <MoneyField label="Monthly spending, in today’s money" value={spend} onChange={setSpend} />
      <MoneyField label="Already invested" value={saved} onChange={setSaved} />
      <MoneyField label="Investing a month" value={monthly} onChange={setMonthly} />
      <details><summary className="py-1 font-medium text-brand">Assumptions</summary><div className="mt-3 space-y-4"><Range label="Return until then" value={before} onChange={setBefore} min={0} max={15} step={0.5} unit="%" /><Range label="Return after" value={after} onChange={setAfter} min={0} max={12} step={0.5} unit="%" /><Range label="Inflation" value={inflation} onChange={setInflation} min={0} max={12} step={0.5} unit="%" /></div></details>
    </>}>
      <Result label={`Needed at ${stop}`} value={inr(r.corpusNeeded)}><p>{r.shortfall <= 0 ? <>On this plan you would have {inr(r.projectedCorpus)}, enough to last past {end}.</> : <>On this plan you would have {inr(r.projectedCorpus)}{r.runsOutAt !== null && <>, which runs out at about age {r.runsOutAt}</>}. {r.monthlyNeeded !== null && r.yearsToGo > 0 && <>Investing <strong className="font-semibold">{inr(r.monthlyNeeded)} a month</strong> would close the gap.</>}</>}</p></Result>
      <TrendChart caption="Projected savings by age" first="Age" x="age" format={(a) => `Age ${a}`} reference={{ value: toPaise(r.corpusNeeded), label: `Needed at ${stop}` }} data={r.path.map((p) => ({ age: p.age, value: toPaise(p.value) }))} series={[{ key: "value", name: "Savings", color: "var(--income)" }]} />
      <FactList items={[["Monthly spending at that age", inr(r.monthlyExpensesAtRetirement)], ["Years to go", String(r.yearsToGo)], ["Years the money must last", String(end - stop)]]} />
      <Note>Your spending is raised by inflation every year, before and after you stop working. Small changes to the assumptions change the result a lot, so try a lower return as well.</Note>
    </ToolLayout>
  );
}
