"use client";
import { ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import { addMonths, formatMonth, monthStart } from "@/lib/dates";
import { formatWhole } from "@/lib/money";
import type { BudgetItem } from "@/server/analytics";
import { CategoryIcon, Empty, Meter, PageHead, Tag } from "./bits";
import { useCategories } from "./entry-form";
import { buttonClass } from "./button-class";
import { Button, Dialog, IconButton, MoneyField, SelectField, useSave } from "./ui";

export function BudgetsView({ items, month, now, averages, months }: { items: BudgetItem[]; month: string; now: string; averages: { categoryId: string; average: number }[]; months: number }) {
  const [editing, setEditing] = useState<BudgetItem | "new" | null>(null);
  const current = month === now;
  const limit = items.reduce((s, i) => s + i.limit, 0);
  const spent = items.reduce((s, i) => s + i.spent, 0);
  const arrow = "inline-flex size-11 items-center justify-center rounded-[10px] text-muted hover:bg-tint hover:text-ink";
  return (
    <>
      <PageHead title="Budgets">{current && <Button onClick={() => setEditing("new")}>Set a budget</Button>}</PageHead>
      <div className="mb-3 flex flex-wrap items-center gap-1">
        {month > addMonths(now, -12) && <Link href={`/budgets?month=${addMonths(month, -1)}`} aria-label="Previous month" className={arrow}><ChevronLeft size={20} aria-hidden /></Link>}
        <h2 className="min-w-36 whitespace-nowrap text-center">{formatMonth(month)}</h2>
        {!current && <Link href={`/budgets?month=${addMonths(month, 1)}`} aria-label="Next month" className={arrow}><ChevronRight size={20} aria-hidden /></Link>}
        {items.length > 0 && <p className="num ml-auto px-1 text-muted">{formatWhole(spent)} of {formatWhole(limit)} used</p>}
      </div>
      <section aria-label="Budgets" className="panel">
        {items.length ? (
          <ul className="divide-y">
            {items.map((b) => (
              <li key={b.categoryId} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 px-4 py-4 sm:px-6">
                <CategoryIcon name={b.icon} />
                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <Link href={`/entries?category=${b.categoryId}&from=${monthStart(month)}`} className="font-semibold hover:underline hover:underline-offset-4">{b.name}</Link>
                    <span className="num">{b.left >= 0 ? <><strong className="font-semibold">{formatWhole(b.left)}</strong> left of {formatWhole(b.limit)}</> : <><strong className="font-semibold">{formatWhole(-b.left)}</strong> over {formatWhole(b.limit)}</>}</span>
                  </div>
                  <Meter percent={b.percent} tone={b.pace === "over" ? "bad" : b.pace === "ahead" ? "warn" : "plain"} mark={current ? (b.projected / b.limit) * 100 : undefined} label={`${b.name}: share of the budget used`} />
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
                    {b.pace === "over" ? <Tag tone="bad">Over budget</Tag> : b.pace === "ahead" ? <Tag tone="warn">Spending fast</Tag> : null}
                    {current ? <span className="num">Heading for about {formatWhole(b.projected)} by month end</span> : <span className="num">{formatWhole(b.spent)} spent</span>}
                  </div>
                </div>
                {current && <IconButton label={`Edit ${b.name} budget`} onClick={() => setEditing(b)} className="-mr-2 -mt-1"><Pencil size={17} aria-hidden /></IconButton>}
              </li>
            ))}
          </ul>
        ) : current ? (
          <Empty title="No budgets yet" action={<Button onClick={() => setEditing("new")}>Set a budget</Button>}>Start with one or two categories that vary, such as eating out or shopping. You get a warning while there is still time to slow down.</Empty>
        ) : <Empty title="No budgets that month" action={<Link href="/budgets" className={buttonClass("quiet")}>Go to this month</Link>}>Budgets count from the month you set them.</Empty>}
      </section>
      {items.length > 0 && current && <p className="mt-3 max-w-[75ch] text-muted">The small mark on a bar shows where the month is heading: your pace so far, plus scheduled payments in that category. A new limit applies from this month on, and past months keep theirs.</p>}
      <Dialog open={editing !== null} title={editing && editing !== "new" ? `${editing.name} budget` : "Set a budget"} onClose={() => setEditing(null)}>
        <BudgetForm item={editing === "new" ? null : editing} taken={items.map((i) => i.categoryId)} averages={averages} months={months} month={now} onClose={() => setEditing(null)} />
      </Dialog>
    </>
  );
}

function BudgetForm({ item, taken, averages, months, month, onClose }: { item: BudgetItem | null; taken: string[]; averages: { categoryId: string; average: number }[]; months: number; month: string; onClose: () => void }) {
  const cats = useCategories().filter((c) => c.kind === "expense" && !taken.includes(c.id));
  const usual = (id: string) => averages.find((a) => a.categoryId === id)?.average ?? 0;
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? "");
  const [limit, setLimit] = useState<number | null>(item ? item.limit / 100 : null);
  const { save, busy, errors, setErrors } = useSave();
  const put = (value: number, done: string) => save(() => api("budgets", "PUT", { categoryId, month, limit: value }), { done, after: onClose });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!categoryId) return setErrors({ categoryId: "Choose a category" });
    if (!limit) return setErrors({ limit: "Enter an amount above zero" });
    void put(limit, "Budget saved");
  };
  const average = usual(categoryId);
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {!item && <SelectField label="Category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} error={errors.categoryId}><option value="">Choose one</option>{[...cats].sort((a, b) => usual(b.id) - usual(a.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</SelectField>}
      <MoneyField label="Monthly limit" value={limit} onChange={setLimit} error={errors.limit} hint={average > 0 ? `You spent about ${formatWhole(average)} a month here over the last ${months === 1 ? "month" : `${months} months`}.` : undefined} />
      {average > 0 && <div className="flex flex-wrap gap-2">{[["Same as usual", 1], ["10% less", 0.9], ["20% less", 0.8]].map(([label, f]) => <Button key={label} kind="quiet" className="!min-h-9 !px-3 !py-1" onClick={() => setLimit(Math.round((average / 100) * (f as number) / 100) * 100)}>{label}</Button>)}</div>}
      <div className="flex justify-end gap-2 pt-2">
        {item && <Button kind="plain" className="mr-auto !text-bad" disabled={busy} onClick={() => put(0, "Budget removed")}>Remove</Button>}
        <Button kind="quiet" onClick={onClose}>Cancel</Button><Button type="submit" busy={busy}>Save budget</Button>
      </div>
    </form>
  );
}
