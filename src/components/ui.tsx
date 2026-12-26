"use client";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { ApiFailure } from "@/lib/api-client";
import { parseAmount } from "@/lib/money";
import { buttonClass, type look } from "./button-class";
import { toast } from "./toast";

export function Button({ kind = "primary", busy, className = "", children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: keyof typeof look; busy?: boolean }) {
  return <button type="button" {...rest} disabled={rest.disabled || busy} aria-busy={busy || undefined} className={buttonClass(kind, className)}>{children}</button>;
}
export function IconButton({ label, children, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" {...rest} aria-label={label} title={label} className={`inline-flex size-11 shrink-0 items-center justify-center rounded-[10px] text-muted transition-colors hover:bg-tint hover:text-ink ${className}`}>{children}</button>;
}

export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string; children: (p: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode }) {
  const id = useId();
  const note = error || hint ? `${id}-note` : undefined;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-medium">{label}</label>
      {children({ id, "aria-describedby": note, "aria-invalid": error ? true : undefined })}
      {note && <p id={note} className={`mt-1 text-sm ${error ? "text-bad" : "text-muted"}`}>{error ?? hint}</p>}
    </div>
  );
}
export function TextField({ label, hint, error, ...rest }: { label: string; hint?: ReactNode; error?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return <Field label={label} hint={hint} error={error}>{(p) => <input {...rest} {...p} className="input" />}</Field>;
}
export function SelectField({ label, hint, error, children, ...rest }: { label: string; hint?: ReactNode; error?: string } & SelectHTMLAttributes<HTMLSelectElement>) {
  return <Field label={label} hint={hint} error={error}>{(p) => <select {...rest} {...p} className="input">{children}</select>}</Field>;
}

const group = (n: number) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
/** Accepts 1,20,000 or 1.2 lakh or 15k, and shows the grouped number when the field is left. */
export function MoneyField({ label, hint, error, value, onChange, placeholder, autoFocus }: { label: string; hint?: ReactNode; error?: string; value: number | null; onChange: (v: number | null) => void; placeholder?: string; autoFocus?: boolean }) {
  const [text, setText] = useState(value === null ? "" : group(value));
  const [known, setKnown] = useState(value);
  if (value !== known) { setKnown(value); setText(value === null ? "" : group(value)); }
  const unread = text.trim() !== "" && parseAmount(text) === null;
  return (
    <Field label={label} hint={hint} error={unread ? "Enter a number, for example 12,500 or 1.2 lakh" : error}>
      {(p) => (
        <div className="relative">
          <span aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-muted">₹</span>
          <input {...p} autoFocus={autoFocus} inputMode="decimal" autoComplete="off" placeholder={placeholder} className="input num !pl-7" value={text}
            onChange={(e) => { setText(e.target.value); const v = e.target.value.trim() ? parseAmount(e.target.value) : null; setKnown(v); onChange(v); }}
            onBlur={() => { if (!unread && value !== null) setText(group(value)); }} />
        </div>
      )}
    </Field>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-[10px] bg-sunken p-1 ring-1 ring-line">
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)} className={`min-h-9 rounded-[7px] px-3 font-medium transition-colors ${v === value ? "bg-surface text-ink ring-1 ring-line" : "text-muted hover:text-ink"}`}>{text}</button>
      ))}
    </div>
  );
}

/** Native dialog: focus trapping, Escape and background inertness come from the browser. */
export function Dialog({ open, title, onClose, children, wide }: { open: boolean; title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (open && !d?.open) d?.showModal();
    if (!open && d?.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose} onMouseDown={(e) => { if (e.target === ref.current) ref.current?.close(); }}
      className={`m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl bg-surface p-0 text-ink ${wide ? "max-w-4xl" : "max-w-lg"}`}>
      {open && (
        <div className="p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id={id}>{title}</h2>
            <IconButton label="Close" onClick={() => ref.current?.close()} className="-mr-2"><X size={20} aria-hidden /></IconButton>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** Runs a save: busy state, field errors, a confirmation, and a refresh of the server-rendered data. */
export function useSave() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [refreshing, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  async function save<T>(work: () => Promise<T>, o: { done?: string; after?: (r: T) => void } = {}) {
    if (busy) return;
    setBusy(true);
    setErrors({});
    try {
      const r = await work();
      if (o.done) toast(o.done);
      o.after?.(r);
      start(() => router.refresh());
    } catch (e) {
      const f = e instanceof ApiFailure ? e : null;
      if (f && Object.keys(f.fields).length) setErrors(f.fields);
      else toast(f?.message ?? "Something went wrong. Try again in a moment.", { bad: true });
    } finally {
      setBusy(false);
    }
  }
  return { save, busy, refreshing, errors, setErrors };
}

export function Confirm({ open, title, text, action, onConfirm, onClose, busy }: { open: boolean; title: string; text: ReactNode; action: string; onConfirm: () => void; onClose: () => void; busy?: boolean }) {
  return (
    <Dialog open={open} title={title} onClose={onClose}>
      <p className="text-muted">{text}</p>
      <div className="mt-6 flex justify-end gap-2">
        <Button kind="quiet" onClick={onClose}>Cancel</Button>
        <Button kind="danger" busy={busy} onClick={onConfirm}>{action}</Button>
      </div>
    </Dialog>
  );
}
