"use client";
import { Archive, ArchiveRestore, Download, Pencil } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { api } from "@/lib/api-client";
import { Download as DownloadLink, PageHead } from "./bits";
import { buttonClass } from "./button-class";
import { Button, Dialog, IconButton, MoneyField, Segmented, SelectField, TextField, useSave } from "./ui";

interface Profile { birthYear: number | null; dependents: number | null; liquidSavings: number | null; investments: number | null; termCover: number | null; healthCover: number | null; emergencyMonths: number; budgetAlertPercent: number }
interface Category { id: string; name: string; kind: "income" | "expense"; group: string; icon: string; archived: boolean }
interface Props { user: { name: string; email: string; demo: boolean }; profile: Profile; categories: Category[]; engine: { available: { host: string; model: string } | null; consented: boolean }; theme: "light" | "dark" }

function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return <section className="grid gap-x-10 gap-y-4 border-t py-7 first:border-t-0 first:pt-0 lg:grid-cols-[260px_minmax(0,1fr)]"><div><h2>{title}</h2>{note && <div className="mt-1.5 text-muted">{note}</div>}</div><div className="min-w-0 max-w-2xl">{children}</div></section>;
}

export function SettingsView({ user, profile, categories, engine, theme }: Props) {
  return (
    <>
      <PageHead title="Settings" />
      <div className="panel p-5 sm:p-7">
        <Section title="You" note="Used for your money health score, emergency fund and planning tools. All of it is optional."><ProfileForm name={user.name} profile={profile} /></Section>
        <Section title="Appearance"><Theme theme={theme} /></Section>
        <Section title="Mentor"><Engine engine={engine} /></Section>
        <Section title="Categories" note="Archived categories keep their past entries and leave the lists."><Categories list={categories} /></Section>
        {!user.demo && <Section title="Sign-in" note={user.email}><Password /></Section>}
        <Section title="Your data" note="You can take everything with you or remove it, at any time."><Data demo={user.demo} /></Section>
      </div>
    </>
  );
}

function ProfileForm({ name: savedName, profile }: { name: string; profile: Profile }) {
  const [name, setName] = useState(savedName);
  const [p, setP] = useState(profile);
  const [year, setYear] = useState(profile.birthYear?.toString() ?? "");
  const [deps, setDeps] = useState(profile.dependents?.toString() ?? "");
  const { save, busy, errors } = useSave();
  const digits = (s: string, n: number) => s.replace(/\D/g, "").slice(0, n);
  const money = (k: "liquidSavings" | "investments" | "termCover" | "healthCover", label: string, hint?: string) => <MoneyField label={label} hint={hint} value={p[k]} onChange={(v) => setP((x) => ({ ...x, [k]: v }))} error={errors[k]} />;
  const submit = (e: FormEvent) => { e.preventDefault(); void save(() => api("profile", "PATCH", { ...p, name, birthYear: year ? Number(year) : null, dependents: deps ? Number(deps) : null }), { done: "Profile saved" }); };
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Name" value={name} maxLength={60} autoComplete="given-name" onChange={(e) => setName(e.target.value)} error={errors.name} />
        <TextField label="Year of birth" inputMode="numeric" value={year} onChange={(e) => setYear(digits(e.target.value, 4))} error={errors.birthYear} />
        <TextField label="People who depend on your income" inputMode="numeric" value={deps} onChange={(e) => setDeps(digits(e.target.value, 2))} error={errors.dependents} />
        <SelectField label="Emergency fund size" value={p.emergencyMonths} onChange={(e) => setP({ ...p, emergencyMonths: Number(e.target.value) })}>{[3, 4, 6, 9, 12].concat([3, 4, 6, 9, 12].includes(profile.emergencyMonths) ? [] : [profile.emergencyMonths]).map((n) => <option key={n} value={n}>{n} months of essentials</option>)}</SelectField>
        {money("liquidSavings", "Savings you can reach in a day", "Bank balance and fixed deposits.")}
        {money("investments", "Investments", "Mutual funds, PPF, EPF, shares.")}
        {money("healthCover", "Health insurance cover")}
        {money("termCover", "Life insurance cover")}
        <SelectField label="Warn me when a budget reaches" value={p.budgetAlertPercent} onChange={(e) => setP({ ...p, budgetAlertPercent: Number(e.target.value) })}>{[50, 60, 70, 75, 80, 85, 90, 95, 100].map((n) => <option key={n} value={n}>{n}%</option>)}</SelectField>
      </div>
      <Button type="submit" busy={busy}>Save profile</Button>
    </form>
  );
}

function Theme({ theme }: { theme: "light" | "dark" }) {
  const [value, setValue] = useState(theme);
  const pick = (t: "light" | "dark") => {
    setValue(t);
    document.documentElement.dataset.theme = t;
    document.cookie = `theme=${t}; path=/; max-age=31536000; samesite=lax`;
  };
  return <Segmented label="Theme" value={value} options={[["light", "Light"], ["dark", "Dark"]]} onChange={pick} />;
}

function Engine({ engine }: { engine: Props["engine"] }) {
  const { save, busy } = useSave();
  if (!engine.available) return <p>Answers come from built-in rules that run on this server. Nothing is sent to a language model, because none is set up on this installation.</p>;
  return (
    <label className="flex items-start gap-3">
      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-brand" checked={engine.consented} disabled={busy} onChange={(e) => save(() => api("profile", "PATCH", { aiConsent: e.target.checked }), { done: e.target.checked ? "Language model turned on" : "Language model turned off" })} />
      <span><span className="font-medium">Use a language model for mentor answers</span><span className="mt-0.5 block text-muted">Your question, first name and the records needed to answer it are sent to {engine.available.host} ({engine.available.model}). When this is off, the built-in rules answer and nothing leaves this server.</span></span>
    </label>
  );
}

const GROUPS = { need: "Needs", want: "Wants", saving: "Set aside", income: "Income" } as Record<string, string>;
function Categories({ list }: { list: Category[] }) {
  const { save, busy } = useSave();
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const fixed = ["Other spending", "Other income"];
  return (
    <>
      {["need", "want", "saving", "income"].map((g) => (
        <div key={g} className="mb-4"><h3 className="mb-1">{GROUPS[g]}</h3>
          <ul>{list.filter((c) => c.group === g).map((c) => (
            <li key={c.id} className="flex min-h-11 items-center justify-between border-b last:border-b-0"><span className={c.archived ? "text-muted" : ""}>{c.name}{c.archived && " (archived)"}</span>
              {!fixed.includes(c.name) && <span className="flex">{!c.archived && <IconButton label={`Edit ${c.name}`} onClick={() => setEditing(c)}><Pencil size={16} aria-hidden /></IconButton>}<IconButton label={c.archived ? `Restore ${c.name}` : `Archive ${c.name}`} disabled={busy} onClick={() => save(() => api(`categories/${c.id}`, "PATCH", { archived: !c.archived }), { done: c.archived ? "Category restored" : "Category archived" })}>{c.archived ? <ArchiveRestore size={17} aria-hidden /> : <Archive size={17} aria-hidden />}</IconButton></span>}
            </li>))}</ul>
        </div>
      ))}
      <Button kind="quiet" onClick={() => setEditing("new")}>Add category</Button>
      <Dialog open={editing !== null} title={editing === "new" ? "Add category" : "Edit category"} onClose={() => setEditing(null)}><CategoryForm item={editing === "new" ? null : editing} onClose={() => setEditing(null)} /></Dialog>
    </>
  );
}
function CategoryForm({ item, onClose }: { item: Category | null; onClose: () => void }) {
  const [name, setName] = useState(item?.name ?? "");
  const [group, setGroup] = useState(item?.group ?? "want");
  const { save, busy, errors, setErrors } = useSave();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setErrors({ name: "Give it a name" });
    const patch = { ...(name.trim() !== item?.name && { name }), ...(item?.kind !== "income" && { group }) };
    void save(() => (item ? api(`categories/${item.id}`, "PATCH", patch) : api("categories", "POST", { name, group, kind: group === "income" ? "income" : "expense" })), { done: item ? "Category saved" : "Category added", after: onClose });
  };
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <TextField label="Name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} error={errors.name} />
      {item?.kind !== "income" && <SelectField label="Counts as" value={group} onChange={(e) => setGroup(e.target.value)} error={errors.group}>{["need", "want", "saving", ...(item ? [] : ["income"])].map((g) => <option key={g} value={g}>{GROUPS[g]}</option>)}</SelectField>}
      <div className="flex justify-end gap-2 pt-2"><Button kind="quiet" onClick={onClose}>Cancel</Button><Button type="submit" busy={busy}>{item ? "Save category" : "Add category"}</Button></div>
    </form>
  );
}

function Password() {
  const [d, setD] = useState({ current: "", next: "" });
  const { save, busy, errors } = useSave();
  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); void save(() => api("auth/password", "POST", d), { done: "Password changed", after: () => setD({ current: "", next: "" }) }); }} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Current password" type="password" autoComplete="current-password" value={d.current} onChange={(e) => setD({ ...d, current: e.target.value })} error={errors.current} />
          <TextField label="New password" type="password" autoComplete="new-password" value={d.next} onChange={(e) => setD({ ...d, next: e.target.value })} error={errors.next} hint="At least 10 characters." />
        </div>
        <Button type="submit" busy={busy} disabled={!d.current || !d.next}>Change password</Button>
      </form>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t pt-4"><p>Signed in on another device you no longer use?</p><Button kind="quiet" busy={busy} onClick={() => save(() => api("auth/sessions", "DELETE"), { done: "Signed out on other devices" })}>Sign out everywhere else</Button></div>
    </>
  );
}

function Data({ demo }: { demo: boolean }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const { save, busy, errors } = useSave();
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <DownloadLink path="account/export" className={buttonClass("quiet")}><Download size={18} aria-hidden />Download everything (JSON)</DownloadLink>
        <DownloadLink path="transactions/export" className={buttonClass("quiet")}><Download size={18} aria-hidden />Entries (CSV)</DownloadLink>
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t pt-4"><p className="max-w-[44ch]">Deleting your account removes every record at once. It cannot be undone.</p><Button kind="danger" onClick={() => setOpen(true)}>Delete account</Button></div>
      <Dialog open={open} title="Delete your account?" onClose={() => { setOpen(false); setPassword(""); }}>
        <form noValidate onSubmit={(e) => { e.preventDefault(); void save(() => api("account", "DELETE", demo ? {} : { password }), { after: () => window.location.assign("/") }); }} className="space-y-4">
          <p className="text-muted">Entries, budgets, goals, debts, conversations and your profile are removed for good. Download them first if you may want them later.</p>
          {!demo && <TextField label="Your password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} />}
          <div className="flex justify-end gap-2 pt-2"><Button kind="quiet" onClick={() => { setOpen(false); setPassword(""); }}>Cancel</Button><Button type="submit" kind="danger" busy={busy} disabled={!demo && !password}>Delete account</Button></div>
        </form>
      </Dialog>
    </>
  );
}
