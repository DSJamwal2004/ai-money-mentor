"use client";
import { CornerDownLeft } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api, ApiFailure } from "@/lib/api-client";
import { guessCategoryName } from "@/lib/categories";
import { formatWhole, toPaise } from "@/lib/money";
import { parseQuickEntry } from "@/lib/quick-add";
import { Button } from "./ui";

export function DemoButton({ kind = "marigold", children = "Open the demo" }: { kind?: "marigold" | "quiet" | "primary"; children?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const start = async () => {
    setBusy(true);
    setError("");
    try {
      await api("auth/demo", "POST");
      window.location.assign("/dashboard");
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : "The demo could not start.");
      setBusy(false);
    }
  };
  return <span className="inline-flex flex-col"><Button kind={kind} busy={busy} onClick={start} className="!min-h-12 !px-6">{busy ? "Preparing the demo" : children}</Button>{error && <span role="alert" className="mt-2 max-w-xs text-sm">{error}</span>}</span>;
}

interface Line { id: number; text: string; category: string; paise: number }
const INCOME = 6_000_000;
const START: Line[] = [{ id: 1, text: "Rent", category: "Rent and housing", paise: 1_800_000 }, { id: 2, text: "Bigbasket", category: "Groceries", paise: 234_000 }, { id: 3, text: "Uber", category: "Transport and fuel", paise: 31_000 }];

/** The product in one gesture: type a line, watch what is left go down. Uses the same parser as the app. */
export function TryIt({ today }: { today: string }) {
  const [lines, setLines] = useState(START);
  const [text, setText] = useState("");
  const [hint, setHint] = useState("");
  const spent = lines.reduce((s, l) => s + l.paise, 0);
  const left = INCOME - spent;
  function add(e: FormEvent) {
    e.preventDefault();
    const entry = parseQuickEntry(text, today);
    if (!entry) return setHint("Include an amount, for example 450 swiggy.");
    if (entry.kind === "income") return setHint("That reads as income. Try something you spent.");
    setHint("");
    setText("");
    setLines((l) => [...l.slice(-3), { id: Date.now(), text: entry.description, category: guessCategoryName(entry.description, "expense"), paise: toPaise(entry.amount) }]);
  }
  return (
    <section aria-label="Try it with sample numbers" className="rounded-[20px] bg-surface p-5 text-ink sm:p-7">
      <div className="flex items-baseline justify-between gap-4"><p className="text-muted">Left this month</p><p className="text-sm text-muted">Sample numbers</p></div>
      <p key={left} aria-live="polite" className={`animate-fade wide num mt-1 text-5xl font-bold ${left < 0 ? "text-bad" : ""}`}>{formatWhole(left)}</p>
      <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-tint" aria-hidden><div className="bg-income transition-[width] duration-500 ease-out" style={{ width: `${Math.max(0, Math.min(100, (left / INCOME) * 100))}%` }} /></div>
      <ul className="num mt-5 divide-y">{lines.map((l) => <li key={l.id} className="animate-fade flex items-baseline justify-between gap-3 py-2.5"><span className="min-w-0"><span className="block truncate font-medium">{l.text}</span><span className="block text-sm text-muted">{l.category}</span></span><span className="font-medium">{formatWhole(l.paise)}</span></li>)}</ul>
      <form onSubmit={add} className="mt-4">
        <label htmlFor="try" className="font-medium">Type something you spent today</label>
        <div className="mt-1.5 flex gap-2"><input id="try" className="input" placeholder="450 swiggy" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} aria-describedby={hint ? "try-hint" : undefined} /><Button type="submit" aria-label="Add this expense" className="!px-3.5"><CornerDownLeft size={18} aria-hidden /></Button></div>
        {hint && <p id="try-hint" role="alert" className="mt-1.5 text-sm text-warn">{hint}</p>}
      </form>
    </section>
  );
}
