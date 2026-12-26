"use client";
import { createContext, useContext, useState, type FormEvent, type ReactNode } from "react";
import { api, ApiFailure } from "@/lib/api-client";
import { today } from "@/lib/dates";
import type { Cat } from "@/server/open";
import type { TransactionItem } from "@/server/transactions";
import { Button, Dialog, MoneyField, Segmented, SelectField, TextField, useSave } from "./ui";

export const CategoriesContext = createContext<Cat[]>([]);
export const useCategories = () => useContext(CategoriesContext);

export function CategoryOptions({ kind }: { kind: "income" | "expense" }) {
  const cats = useCategories().filter((c) => c.kind === kind);
  if (kind === "income") return cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>);
  return ([["need", "Needs"], ["want", "Wants"], ["saving", "Set aside"]] as const).map(([g, label]) => {
    const list = cats.filter((c) => c.group === g);
    return list.length ? <optgroup key={g} label={label}>{list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup> : null;
  });
}

const blank = () => ({ kind: "expense" as "income" | "expense", amount: null as number | null, date: today(), description: "", categoryId: "", note: "", method: "upi" });
type Draft = ReturnType<typeof blank>;

export function EntryDialog({ open, onClose, entry, onDelete }: { open: boolean; onClose: () => void; entry?: TransactionItem | null; onDelete?: () => void }) {
  return (
    <Dialog open={open} title={entry ? "Edit entry" : "Add entry"} onClose={onClose}>
      <EntryForm entry={entry} onClose={onClose} onDelete={onDelete} />
    </Dialog>
  );
}

function EntryForm({ entry, onClose, onDelete }: { entry?: TransactionItem | null; onClose: () => void; onDelete?: () => void }) {
  const cats = useCategories();
  const [d, setD] = useState<Draft>(entry ? { kind: entry.kind, amount: entry.amountPaise / 100, date: entry.occurredOn, description: entry.description, categoryId: entry.categoryId, note: entry.note ?? "", method: entry.method } : blank());
  const [quick, setQuick] = useState("");
  const [quickError, setQuickError] = useState("");
  const [reading, setReading] = useState(false);
  const { save, busy, errors, setErrors } = useSave();
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));

  async function read(e: FormEvent) {
    e.preventDefault();
    if (!quick.trim()) return;
    setReading(true);
    setQuickError("");
    try {
      const r = await api<{ amount: number; description: string; date: string; kind: "income" | "expense"; categoryId: string }>("transactions/parse", "POST", { text: quick });
      set({ amount: r.amount, description: r.description, date: r.date, kind: r.kind, categoryId: r.categoryId });
    } catch (err) {
      setQuickError(err instanceof ApiFailure ? err.message : "That could not be read.");
    } finally { setReading(false); }
  }
  /** Fills in a category from the description, unless one was chosen already. */
  async function suggest() {
    if (d.categoryId || !d.description.trim() || !d.amount) return;
    try {
      const r = await api<{ categoryId: string; kind: string }>("transactions/parse", "POST", { text: `${d.amount} ${d.description}` });
      if (r.kind === d.kind) setD((x) => (x.categoryId ? x : { ...x, categoryId: r.categoryId }));
    } catch { /* the user can still pick one */ }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    const missing: Record<string, string> = {};
    if (!d.amount) missing.amount = "Enter an amount above zero";
    if (!d.description.trim()) missing.description = "Say what this was for";
    if (!d.categoryId) missing.categoryId = "Choose a category";
    if (Object.keys(missing).length) return setErrors(missing);
    const body = { ...d, note: d.note || null };
    void save(() => (entry ? api(`transactions/${entry.id}`, "PUT", body) : api("transactions", "POST", body)), { done: entry ? "Entry saved" : "Entry added", after: onClose });
  }
  return (
    <>
      {!entry && (
        <form onSubmit={read} className="mb-5 rounded-xl bg-sunken p-4">
          <label htmlFor="quick" className="font-medium">Type it the way you would say it</label>
          <div className="mt-2 flex gap-2">
            <input id="quick" autoFocus className="input" placeholder="450 swiggy yesterday" value={quick} onChange={(e) => setQuick(e.target.value)} aria-describedby={quickError ? "quick-error" : undefined} />
            <Button type="submit" kind="quiet" busy={reading}>Fill in</Button>
          </div>
          {quickError && <p id="quick-error" role="alert" className="mt-2 text-sm text-bad">{quickError}</p>}
        </form>
      )}
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Segmented label="Type" value={d.kind} options={[["expense", "Expense"], ["income", "Income"]]} onChange={(kind) => set({ kind, categoryId: cats.find((c) => c.id === d.categoryId)?.kind === kind ? d.categoryId : "" })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyField label="Amount" value={d.amount} onChange={(amount) => set({ amount })} error={errors.amount} />
          <TextField label="Date" type="date" max={today()} value={d.date} onChange={(e) => set({ date: e.target.value })} error={errors.date} />
        </div>
        <TextField label="Description" value={d.description} maxLength={200} onChange={(e) => set({ description: e.target.value })} onBlur={suggest} error={errors.description} placeholder={d.kind === "income" ? "Salary" : "Vegetables, Uber, electricity bill"} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Category" value={d.categoryId} onChange={(e) => set({ categoryId: e.target.value })} error={errors.categoryId}><option value="">Choose one</option><CategoryOptions kind={d.kind} /></SelectField>
          <SelectField label="Paid by" value={d.method} onChange={(e) => set({ method: e.target.value })}>{[["upi", "UPI"], ["card", "Card"], ["bank", "Bank transfer"], ["cash", "Cash"], ["other", "Other"]].map(([v, t]) => <option key={v} value={v}>{t}</option>)}</SelectField>
        </div>
        <TextField label="Note (optional)" value={d.note} maxLength={500} onChange={(e) => set({ note: e.target.value })} />
        <div className="flex justify-end gap-2 pt-2">{onDelete && <Button kind="plain" className="mr-auto !text-bad" onClick={onDelete}>Delete</Button>}<Button kind="quiet" onClick={onClose}>Cancel</Button><Button type="submit" busy={busy}>{entry ? "Save entry" : "Add entry"}</Button></div>
      </form>
    </>
  );
}

const AddContext = createContext<() => void>(() => {});
export const useAddEntry = () => useContext(AddContext);
export function EntryProvider({ categories, children }: { categories: Cat[]; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <CategoriesContext value={categories}>
      <AddContext value={() => setOpen(true)}>{children}</AddContext>
      <EntryDialog open={open} onClose={() => setOpen(false)} />
    </CategoriesContext>
  );
}
export function AddEntryButton({ kind = "primary" }: { kind?: "primary" | "quiet" | "marigold" }) {
  return <Button kind={kind} onClick={useAddEntry()}>Add entry</Button>;
}
