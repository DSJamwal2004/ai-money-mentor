"use client";
import { Pause, Pencil, Play, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import { formatDate } from "@/lib/dates";
import { formatINR, formatWhole } from "@/lib/money";
import type { RecurringItem } from "@/server/recurring";
import { CategoryIcon, Empty, PageHead, Tag } from "./bits";
import { CategoryOptions, useCategories } from "./entry-form";
import { Button, Confirm, Dialog, IconButton, MoneyField, Segmented, SelectField, TextField, useSave } from "./ui";

const EVERY = { weekly: "Every week", monthly: "Every month", quarterly: "Every 3 months", yearly: "Every year" };

export function RecurringView({ items, today, income, expense }: { items: RecurringItem[]; today: string; income: number; expense: number }) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<RecurringItem | null>(null);
  const [removing, setRemoving] = useState<RecurringItem | null>(null);
  const { save, busy } = useSave();
  const sorted = [...items].sort((a, b) => (a.next ?? "9999").localeCompare(b.next ?? "9999"));
  return (
    <>
      <PageHead title="Recurring" note={items.length ? `${formatWhole(expense)} goes out and ${formatWhole(income)} comes in each month, on average.` : undefined}><Button onClick={() => setAdding(true)}>Add recurring</Button></PageHead>
      <section aria-label="Recurring payments" className="panel">
        {sorted.length ? (
          <ul className="divide-y">
            {sorted.map((r) => (
              <li key={r.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:px-6">
                <CategoryIcon name={r.icon} />
                <div className="min-w-0"><p className="truncate font-medium">{r.description}</p><p className="text-sm text-muted">{EVERY[r.frequency]}, {r.pausedAt ? "paused" : r.next ? `next on ${formatDate(r.next)}` : "ended"}</p></div>
                <div className="flex items-center gap-3">{r.pausedAt && <span className="max-sm:hidden"><Tag>Paused</Tag></span>}<span className={`num font-semibold ${r.kind === "income" ? "text-good" : ""}`}>{r.kind === "income" ? "+" : ""}{formatINR(r.amountPaise)}</span></div>
                <div className="-mr-2 flex max-sm:col-span-3 max-sm:justify-end">
                  <IconButton label={r.pausedAt ? `Resume ${r.description}` : `Pause ${r.description}`} disabled={busy} onClick={() => save(() => api(`recurring/${r.id}`, "PATCH", { paused: !r.pausedAt }), { done: r.pausedAt ? "Resumed" : "Paused" })}>{r.pausedAt ? <Play size={17} aria-hidden /> : <Pause size={17} aria-hidden />}</IconButton>
                  <IconButton label={`Edit ${r.description}`} onClick={() => setEditing(r)}><Pencil size={17} aria-hidden /></IconButton>
                  <IconButton label={`Delete ${r.description}`} onClick={() => setRemoving(r)}><Trash2 size={17} aria-hidden /></IconButton>
                </div>
              </li>
            ))}
          </ul>
        ) : <Empty title="Nothing recurring yet" action={<Button onClick={() => setAdding(true)}>Add recurring</Button>}>Add your salary, rent, EMIs, SIPs and subscriptions once. They are recorded on their date and counted before you spend.</Empty>}
      </section>
      <p className="mt-3 max-w-[75ch] text-muted">These are records only. No payment is made or scheduled with your bank.</p>
      <Dialog open={adding} title="Add recurring" onClose={() => setAdding(false)}><AddForm today={today} onClose={() => setAdding(false)} /></Dialog>
      <Dialog open={editing !== null} title="Edit recurring" onClose={() => setEditing(null)}>{editing && <EditForm item={editing} onClose={() => setEditing(null)} />}</Dialog>
      <Confirm open={removing !== null} title={`Delete ${removing?.description}?`} text="Future entries stop. Entries already recorded stay as they are." action="Delete" busy={busy} onClose={() => setRemoving(null)} onConfirm={() => save(() => api(`recurring/${removing!.id}`, "DELETE"), { done: "Recurring payment deleted", after: () => setRemoving(null) })} />
    </>
  );
}

function AddForm({ today, onClose }: { today: string; onClose: () => void }) {
  const cats = useCategories();
  const [d, setD] = useState({ kind: "expense" as "income" | "expense", amount: null as number | null, description: "", categoryId: "", frequency: "monthly", startsOn: today, endsOn: "" });
  const set = (p: Partial<typeof d>) => setD((x) => ({ ...x, ...p }));
  const { save, busy, errors, setErrors } = useSave();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const miss: Record<string, string> = {};
    if (!d.description.trim()) miss.description = "Say what this is for";
    if (!d.amount) miss.amount = "Enter an amount above zero";
    if (!d.categoryId) miss.categoryId = "Choose a category";
    if (Object.keys(miss).length) return setErrors(miss);
    void save(() => api("recurring", "POST", { ...d, endsOn: d.endsOn || null }), { done: "Recurring payment added", after: onClose });
  };
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Segmented label="Type" value={d.kind} options={[["expense", "Expense"], ["income", "Income"]]} onChange={(kind) => set({ kind, categoryId: cats.find((c) => c.id === d.categoryId)?.kind === kind ? d.categoryId : "" })} />
      <TextField label="Description" value={d.description} maxLength={200} placeholder={d.kind === "income" ? "Salary" : "Rent, Netflix, home loan EMI"} onChange={(e) => set({ description: e.target.value })} error={errors.description} />
      <div className="grid gap-4 sm:grid-cols-2">
        <MoneyField label="Amount" value={d.amount} onChange={(amount) => set({ amount })} error={errors.amount} />
        <SelectField label="Category" value={d.categoryId} onChange={(e) => set({ categoryId: e.target.value })} error={errors.categoryId}><option value="">Choose one</option><CategoryOptions kind={d.kind} /></SelectField>
        <SelectField label="How often" value={d.frequency} onChange={(e) => set({ frequency: e.target.value })}>{Object.entries(EVERY).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</SelectField>
        <TextField label="First date" type="date" value={d.startsOn} onChange={(e) => set({ startsOn: e.target.value })} error={errors.startsOn} hint={d.startsOn < today ? "Dates that have passed are recorded now." : undefined} />
        <TextField label="Last date (optional)" type="date" min={d.startsOn} value={d.endsOn} onChange={(e) => set({ endsOn: e.target.value })} error={errors.endsOn} />
      </div>
      <div className="flex justify-end gap-2 pt-2"><Button kind="quiet" onClick={onClose}>Cancel</Button><Button type="submit" busy={busy}>Add recurring</Button></div>
    </form>
  );
}
function EditForm({ item, onClose }: { item: RecurringItem; onClose: () => void }) {
  const [description, setDescription] = useState(item.description);
  const [amount, setAmount] = useState<number | null>(item.amountPaise / 100);
  const { save, busy, errors, setErrors } = useSave();
  const submit = (e: FormEvent) => { e.preventDefault(); if (!amount) return setErrors({ amount: "Enter an amount above zero" }); void save(() => api(`recurring/${item.id}`, "PATCH", { description, amount }), { done: "Changes saved", after: onClose }); };
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <TextField label="Description" value={description} maxLength={200} onChange={(e) => setDescription(e.target.value)} error={errors.description} />
      <MoneyField label="Amount" value={amount} onChange={setAmount} error={errors.amount} hint="Applies to future entries. Recorded ones keep their amount." />
      <div className="flex justify-end gap-2 pt-2"><Button kind="quiet" onClick={onClose}>Cancel</Button><Button type="submit" busy={busy}>Save</Button></div>
    </form>
  );
}
