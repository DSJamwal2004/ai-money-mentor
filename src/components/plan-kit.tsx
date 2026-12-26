"use client";
import { useId, useState, type ReactNode } from "react";
import { formatWhole, toPaise } from "@/lib/money";

export interface Facts {
  months: number; income: number; spending: number; saved: number; age: number | null; liquid: number; investments: number;
  categories: { id: string; name: string; group: string; average: number }[];
  goals: { id: string; name: string; remaining: number; pace: number }[];
}
/** The tools work in rupees; display helpers take paise. */
export const inr = (rupees: number) => formatWhole(toPaise(rupees));
export const span = (months: number) => {
  const y = Math.floor(months / 12), m = months % 12;
  return [y && `${y} ${y === 1 ? "year" : "years"}`, (m || !y) && `${m} ${m === 1 ? "month" : "months"}`].filter(Boolean).join(" ");
};

/** A number box and a slider on the same value. The box accepts any number; the value is kept within the limits. */
export function Range({ label, value, onChange, min, max, step, unit }: { label: string; value: number; onChange: (n: number) => void; min: number; max: number; step: number; unit?: string }) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="font-medium">{label}</label>
        <span className="flex items-center gap-1.5">
          {unit === "₹" && <span className="text-muted">₹</span>}
          <input id={id} inputMode="decimal" className="input num !min-h-10 !w-20 !py-1 text-right" value={text ?? String(value)} onFocus={(e) => e.target.select()}
            onChange={(e) => { setText(e.target.value); const n = Number(e.target.value); if (e.target.value.trim() && Number.isFinite(n) && n >= min && n <= max) onChange(n); }}
            onBlur={() => { const n = Number(text); if (text?.trim() && Number.isFinite(n)) onChange(clamp(n)); setText(null); }} />
          {unit && unit !== "₹" && <span className="text-muted">{unit}</span>}
        </span>
      </div>
      <input type="range" tabIndex={-1} aria-hidden="true" min={min} max={max} step={step} value={value} onChange={(e) => { setText(null); onChange(Number(e.target.value)); }} />
    </div>
  );
}
export function ToolLayout({ inputs, children }: { inputs: ReactNode; children: ReactNode }) {
  return <div className="panel grid lg:grid-cols-[320px_minmax(0,1fr)]"><div className="space-y-5 border-b p-5 sm:p-6 lg:border-b-0 lg:border-r">{inputs}</div><div className="min-w-0 p-5 sm:p-6">{children}</div></div>;
}
export function Result({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
  return <div className="mb-6" aria-live="polite"><p className="text-muted">{label}</p><p className="wide num mt-0.5 text-4xl font-bold">{value}</p>{children && <div className="mt-2 max-w-[62ch]">{children}</div>}</div>;
}
export function Facts({ items }: { items: [string, string][] }) {
  return <dl className="num mt-5">{items.map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-t py-2.5"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}</dl>;
}
export const Note = ({ children }: { children: ReactNode }) => <p className="mt-5 max-w-[70ch] text-sm text-muted">{children}</p>;
