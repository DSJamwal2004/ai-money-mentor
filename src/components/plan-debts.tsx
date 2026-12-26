"use client";
import { Pencil, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import { payoff } from "@/lib/finance/debts";
import { formatWhole, toPaise } from "@/lib/money";
import type { DebtItem } from "@/server/analytics";
import { Empty } from "./bits";
import { TrendChart } from "./charts";
import { inr, Note, Result, span } from "./plan-kit";
import { Button, Dialog, IconButton, MoneyField, TextField, useSave } from "./ui";

export function DebtTool({ debts }: { debts: DebtItem[] }) {
  const [editing, setEditing] = useState<DebtItem | "new" | null>(null);
  const [extra, setExtra] = useState<number | null>(null);
  const { save, busy } = useSave();
  const list = debts.map((d) => ({ name: d.name, balance: d.balancePaise / 100, annualRate: d.annualRate, minPayment: d.minPaymentPaise / 100 }));
  const base = payoff(list, 0, "avalanche");
  const high = payoff(list, extra ?? 0, "avalanche");
  const small = payoff(list, extra ?? 0, "snowball");
  const months = Math.max(high?.months ?? 0, small?.months ?? 0);
  const step = Math.max(1, Math.ceil(months / 60));
  const data = high && small ? Array.from({ length: Math.ceil(months / step) + 1 }, (_, i) => { const m = Math.min(i * step, months); return { month: m, high: toPaise(high.balances[m] ?? 0), small: toPaise(small.balances[m] ?? 0) }; }) : [];
  const same = high && small && Math.abs(high.totalInterest - small.totalInterest) < 1;
  return (
    <>
      <section className="panel" aria-labelledby="owed">
        <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6"><h2 id="owed">What you owe</h2>{debts.length > 0 && <Button kind="quiet" onClick={() => setEditing("new")}>Add debt</Button>}</div>
        {debts.length ? <ul className="divide-y border-t">{debts.map((d) => (
          <li key={d.id} className="flex items-center gap-3 px-5 py-2.5 sm:px-6">
            <div className="min-w-0 flex-1"><p className="truncate font-medium">{d.name}</p><p className="num text-sm text-muted">{d.annualRate}% a year, {formatWhole(d.minPaymentPaise)} a month</p></div>
            <span className="num font-semibold">{formatWhole(d.balancePaise)}</span>
            <div className="-mr-2 flex"><IconButton label={`Edit ${d.name}`} onClick={() => setEditing(d)}><Pencil size={17} aria-hidden /></IconButton><IconButton label={`Delete ${d.name}`} disabled={busy} onClick={() => save(() => api(`debts/${d.id}`, "DELETE"), { done: "Debt deleted" })}><Trash2 size={17} aria-hidden /></IconButton></div>
          </li>))}</ul>
        : <Empty title="No debts recorded" action={<Button onClick={() => setEditing("new")}>Add debt</Button>}>Add a loan or card balance to see when it clears and how much interest a little extra saves.</Empty>}
      </section>
      {debts.length > 0 && (
        <section className="panel mt-5 grid lg:grid-cols-[320px_minmax(0,1fr)]" aria-label="Payoff plan">
          <div className="border-b p-5 sm:p-6 lg:border-b-0 lg:border-r"><MoneyField label="Extra payment a month" value={extra} onChange={setExtra} hint="Paid on top of every regular payment. When one debt clears, its payment moves to the next." /></div>
          <div className="min-w-0 p-5 sm:p-6">
            {!high || !small ? <p className="text-bad">These payments do not cover the interest, so the balance never falls. Add an extra amount to find one that works.</p> : <>
              <Result label="Debt free in" value={span(high.months)}>
                {extra && base ? <p>That is <strong className="font-semibold">{span(base.months - high.months)} sooner</strong> and saves {inr(base.totalInterest - high.totalInterest)} in interest.</p> : <p>Interest until then adds up to {inr(high.totalInterest)}.</p>}
              </Result>
              {list.length > 1 && (same ? <p className="mb-6 max-w-[62ch] text-muted">{extra ? "With this amount, paying the highest rate first or the smallest balance first ends the same way." : "The order only matters once you pay something extra. Add an amount to compare paying the highest rate first with the smallest balance first."}</p> : <div className="mb-6 grid gap-3 sm:grid-cols-2">{([["Highest rate first", high, "Costs the least interest"], ["Smallest balance first", small, "Clears the first debt sooner"]] as const).map(([t, r, why]) => (
                <div key={t} className="rounded-[10px] bg-sunken p-4"><h3>{t}</h3><p className="text-sm text-muted">{why}</p><p className="num mt-2">{span(r.months)}, {inr(r.totalInterest)} interest</p><ol className="mt-2 list-decimal pl-5 text-muted">{r.order.map((o) => <li key={o.name + o.month}>{o.name} in month {o.month}</li>)}</ol></div>))}</div>)}
              <TrendChart caption="Total owed by month" first="Month" x="month" format={(m) => `Month ${m}`} data={data} series={same || list.length < 2 ? [{ key: "high", name: "Total owed", color: "var(--income)" }] : [{ key: "high", name: "Highest rate first", color: "var(--income)" }, { key: "small", name: "Smallest balance first", color: "var(--spend)" }]} />
              <Note>Assumes fixed rates and no new borrowing.</Note>
            </>}
          </div>
        </section>
      )}
      <Dialog open={editing !== null} title={editing === "new" ? "Add debt" : "Edit debt"} onClose={() => setEditing(null)}><DebtForm item={editing === "new" ? null : editing} onClose={() => setEditing(null)} /></Dialog>
    </>
  );
}

function DebtForm({ item, onClose }: { item: DebtItem | null; onClose: () => void }) {
  const [name, setName] = useState(item?.name ?? "");
  const [balance, setBalance] = useState<number | null>(item ? item.balancePaise / 100 : null);
  const [rate, setRate] = useState(item ? String(item.annualRate) : "");
  const [pay, setPay] = useState<number | null>(item ? item.minPaymentPaise / 100 : null);
  const { save, busy, errors, setErrors } = useSave();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const miss: Record<string, string> = {};
    if (!name.trim()) miss.name = "Give it a name";
    if (!balance) miss.balance = "Enter an amount above zero";
    if (!rate.trim() || !Number.isFinite(Number(rate))) miss.annualRate = "Enter the yearly rate, for example 36";
    if (!pay) miss.minPayment = "Enter an amount above zero";
    if (Object.keys(miss).length) return setErrors(miss);
    const body = { name, balance, annualRate: Number(rate), minPayment: pay };
    void save(() => (item ? api(`debts/${item.id}`, "PUT", body) : api("debts", "POST", body)), { done: item ? "Debt saved" : "Debt added", after: onClose });
  };
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <TextField label="Name" value={name} maxLength={60} placeholder="Credit card, car loan" onChange={(e) => setName(e.target.value)} error={errors.name} />
      <div className="grid gap-4 sm:grid-cols-2"><MoneyField label="Amount owed" value={balance} onChange={setBalance} error={errors.balance} /><TextField label="Yearly interest rate (%)" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} error={errors.annualRate} hint="Cards often charge 36% to 42%." /></div>
      <MoneyField label="Payment a month" value={pay} onChange={setPay} error={errors.minPayment} hint="The EMI, or the amount you usually pay." />
      <div className="flex justify-end gap-2 pt-2"><Button kind="quiet" onClick={onClose}>Cancel</Button><Button type="submit" busy={busy}>{item ? "Save debt" : "Add debt"}</Button></div>
    </form>
  );
}
