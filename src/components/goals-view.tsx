"use client";
import { Pencil, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import { formatDate } from "@/lib/dates";
import { formatWhole } from "@/lib/money";
import type { GoalItem } from "@/server/analytics";
import { Empty, Meter, PageHead, Tag } from "./bits";
import { Button, Confirm, Dialog, IconButton, MoneyField, Segmented, SelectField, TextField, useSave } from "./ui";

const KINDS = [["emergency", "Emergency fund"], ["purchase", "Purchase"], ["travel", "Travel"], ["education", "Education"], ["home", "Home"], ["other", "Other"]] as const;
type Emergency = { months: number; essentials: number; target: number };
type Preset = { name: string; kind: string; target: number };

export function GoalsView({ goals, today, emergency }: { goals: GoalItem[]; today: string; emergency: Emergency }) {
  const [editing, setEditing] = useState<GoalItem | Preset | "new" | null>(null);
  const [money, setMoney] = useState<GoalItem | null>(null);
  const [removing, setRemoving] = useState<GoalItem | null>(null);
  const { save, busy } = useSave();
  const saved = goals.reduce((s, g) => s + g.saved, 0);
  const suggest = emergency.target > 0 && !goals.some((g) => g.kind === "emergency");
  const preset = () => setEditing({ name: "Emergency fund", kind: "emergency", target: Math.ceil(emergency.target / 100 / 1000) * 1000 });
  return (
    <>
      <PageHead title="Goals" note={goals.length ? `${formatWhole(saved)} set aside across ${goals.length} ${goals.length === 1 ? "goal" : "goals"}.` : undefined}><Button onClick={() => setEditing("new")}>New goal</Button></PageHead>
      {suggest && (
        <section className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[14px] bg-tint p-5">
          <div className="max-w-[62ch]"><h2>Start with an emergency fund</h2><p className="mt-1">Your essentials cost about {formatWhole(emergency.essentials)} a month. {emergency.months} months of that is {formatWhole(emergency.target)}, enough to get through a job loss or a hospital bill without borrowing.</p></div>
          <Button onClick={preset}>Create this goal</Button>
        </section>
      )}
      {goals.length ? (
        <ul className="grid gap-5 lg:grid-cols-2">
          {goals.map((g) => (
            <li key={g.id} className="panel flex flex-col p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div><h2>{g.name}</h2><p className="mt-0.5 text-muted">{g.targetDate ? `By ${formatDate(g.targetDate)}` : "No date set"}</p></div>
                <div className="-mr-3 -mt-2 flex"><IconButton label={`Edit ${g.name}`} onClick={() => setEditing(g)}><Pencil size={17} aria-hidden /></IconButton><IconButton label={`Delete ${g.name}`} onClick={() => setRemoving(g)}><Trash2 size={17} aria-hidden /></IconButton></div>
              </div>
              <p className="num mb-2 mt-5 flex items-baseline justify-between gap-3"><span><span className="wide text-2xl font-bold">{formatWhole(g.saved)}</span><span className="text-muted"> of {formatWhole(g.targetPaise)}</span></span><span className="font-medium">{Math.floor(g.percent)}%</span></p>
              <Meter percent={g.percent} label={`${g.name} progress`} tone={g.status === "reached" ? "good" : "plain"} />
              <div className="mb-5 mt-3 flex-1 space-y-1.5"><GoalNote g={g} /></div>
              <div><Button kind="quiet" onClick={() => setMoney(g)}>Record money</Button></div>
            </li>
          ))}
        </ul>
      ) : <div className="panel"><Empty title="No goals yet" action={<Button kind={suggest ? "quiet" : "primary"} onClick={() => setEditing("new")}>New goal</Button>}>Name what you are saving for and how much it costs. You will see what to put aside each month to get there on time.</Empty></div>}
      <p className="mt-4 max-w-[75ch] text-muted">Goals are a record you keep. AI Money Mentor does not hold or move money.</p>

      <Dialog open={editing !== null} title={editing && editing !== "new" && "id" in editing ? "Edit goal" : "New goal"} onClose={() => setEditing(null)}><GoalForm start={editing === "new" ? null : editing} today={today} onClose={() => setEditing(null)} /></Dialog>
      <Dialog open={money !== null} title={money?.name ?? ""} onClose={() => setMoney(null)}>{money && <MoneyForm goal={money} today={today} onClose={() => setMoney(null)} />}</Dialog>
      <Confirm open={removing !== null} title={`Delete ${removing?.name}?`} text="The goal and its savings history are removed. Your entries are not affected." action="Delete goal" busy={busy} onClose={() => setRemoving(null)}
        onConfirm={() => save(() => api(`goals/${removing!.id}`, "DELETE"), { done: "Goal deleted", after: () => setRemoving(null) })} />
    </>
  );
}

function GoalNote({ g }: { g: GoalItem }) {
  if (g.status === "reached") return <Tag tone="good">Reached</Tag>;
  if (g.status === "overdue") return <><Tag tone="warn">Date passed</Tag><p className="text-muted">{formatWhole(g.remaining)} is still to go. Choose a later date to see a new monthly amount.</p></>;
  const pace = g.monthlyPace > 0 ? `You have been adding about ${formatWhole(g.monthlyPace)} a month.` : "Nothing added recently.";
  if (g.status === "open") return <p className="text-muted">{pace}{g.monthsAtPace ? ` At that pace it takes ${g.monthsAtPace} more ${g.monthsAtPace === 1 ? "month" : "months"}.` : ""}</p>;
  return <>{g.status === "behind" ? <Tag tone="warn">Behind</Tag> : <Tag tone="good">On track</Tag>}<p className="text-muted">Needs {formatWhole(g.neededMonthly ?? 0)} a month for {g.monthsLeft} {g.monthsLeft === 1 ? "month" : "months"}. {pace}</p></>;
}

function GoalForm({ start, today, onClose }: { start: GoalItem | Preset | null; today: string; onClose: () => void }) {
  const old = start && "id" in start ? start : null;
  const [d, setD] = useState({ name: start?.name ?? "", kind: (start?.kind ?? "purchase") as string, target: old ? old.targetPaise / 100 : start && "target" in start ? start.target : null, targetDate: old?.targetDate ?? "" });
  const { save, busy, errors, setErrors } = useSave();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!d.name.trim()) return setErrors({ name: "Give the goal a name" });
    if (!d.target) return setErrors({ target: "Enter an amount above zero" });
    const body = { ...d, targetDate: d.targetDate || null };
    void save(() => (old ? api(`goals/${old.id}`, "PUT", body) : api("goals", "POST", body)), { done: old ? "Goal saved" : "Goal created", after: onClose });
  };
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <TextField label="Name" value={d.name} maxLength={60} placeholder="Laptop, Goa trip, home deposit" onChange={(e) => setD({ ...d, name: e.target.value })} error={errors.name} />
      <SelectField label="Type" value={d.kind} onChange={(e) => setD({ ...d, kind: e.target.value })}>{KINDS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</SelectField>
      <div className="grid gap-4 sm:grid-cols-2"><MoneyField label="Amount" value={d.target} onChange={(target) => setD({ ...d, target })} error={errors.target} /><TextField label="Target date (optional)" type="date" min={today} value={d.targetDate} onChange={(e) => setD({ ...d, targetDate: e.target.value })} error={errors.targetDate} /></div>
      <div className="flex justify-end gap-2 pt-2"><Button kind="quiet" onClick={onClose}>Cancel</Button><Button type="submit" busy={busy}>{old ? "Save goal" : "Create goal"}</Button></div>
    </form>
  );
}

function MoneyForm({ goal, today, onClose }: { goal: GoalItem; today: string; onClose: () => void }) {
  const [way, setWay] = useState<"in" | "out">("in");
  const [amount, setAmount] = useState<number | null>(null);
  const [date, setDate] = useState(today);
  const { save, busy, errors, setErrors } = useSave();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!amount) return setErrors({ amount: "Enter an amount above zero" });
    void save(() => api(`goals/${goal.id}/contributions`, "POST", { amount: way === "in" ? amount : -amount, date }), { done: way === "in" ? "Added to goal" : "Taken out of goal", after: onClose });
  };
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Segmented label="Direction" value={way} options={[["in", "Put in"], ["out", "Take out"]]} onChange={setWay} />
      <div className="grid gap-4 sm:grid-cols-2"><MoneyField label="Amount" autoFocus value={amount} onChange={setAmount} error={errors.amount} hint={way === "out" ? `${formatWhole(goal.saved)} in this goal` : goal.neededMonthly ? `${formatWhole(goal.neededMonthly)} a month keeps it on time` : undefined} /><TextField label="Date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} error={errors.date} /></div>
      <div className="flex justify-end gap-2 pt-2"><Button kind="quiet" onClick={onClose}>Cancel</Button><Button type="submit" busy={busy}>{way === "in" ? "Add to goal" : "Take out"}</Button></div>
    </form>
  );
}
