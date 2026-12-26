"use client";
import { FileUp } from "lucide-react";
import { useState, type DragEvent } from "react";
import { api, ApiFailure } from "@/lib/api-client";
import { MAX_CSV_BYTES, type ImportRow } from "@/lib/csv";
import { formatDate } from "@/lib/dates";
import { formatINR, toPaise } from "@/lib/money";
import { CategoryOptions } from "./entry-form";
import { toast } from "./toast";
import { Button, Dialog, useSave } from "./ui";

type Row = ImportRow & { categoryId: string; duplicate: boolean };
interface Preview { rows: Row[]; errors: { line: number; reason: string }[]; errorCount: number; dateFormat: string }

export function ImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <Dialog open={open} onClose={onClose} title="Import a statement" wide><Importer onClose={onClose} /></Dialog>;
}

function Importer({ onClose }: { onClose: () => void }) {
  const [file, setFile] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [skip, setSkip] = useState<Set<number>>(new Set());
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [over, setOver] = useState(false);
  const { save, busy } = useSave();

  async function read(f: File | undefined) {
    if (!f) return;
    setError("");
    if (f.size > MAX_CSV_BYTES) return setError("This file is over 1 MB. Export a shorter period and try again.");
    if (/\.(xlsx?|pdf)$/i.test(f.name)) return setError("This is not a CSV file. In your bank's site choose CSV, or open the file in a spreadsheet and save it as CSV.");
    setReading(true);
    try {
      const p = await api<Preview>("imports/preview", "POST", { text: await f.text() });
      setFile(f.name);
      setPreview(p);
      setSkip(new Set(p.rows.flatMap((r, i) => (r.duplicate ? [i] : []))));
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : "The file could not be read.");
    } finally { setReading(false); }
  }
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); void read(e.dataTransfer.files[0]); };

  if (!preview)
    return (
      <>
        <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}
          className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors focus-within:border-brand hover:border-brand ${over ? "border-brand bg-tint" : ""}`}>
          <FileUp size={30} aria-hidden className="text-brand" />
          <span className="font-semibold">{reading ? "Reading the file" : "Choose a CSV file, or drop it here"}</span>
          <span className="max-w-[46ch] text-muted">Works with statements that have a date, a description, and either an amount or debit and credit columns.</span>
          <input type="file" accept=".csv,text/csv,text/plain" className="sr-only" disabled={reading} onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {error && <p role="alert" className="mt-3 rounded-[10px] bg-bad-tint px-4 py-3 text-bad">{error}</p>}
        <p className="mt-4 text-muted">You review every row before anything is saved. The file itself is not kept.</p>
      </>
    );

  const chosen = preview.rows.filter((_, i) => !skip.has(i));
  const dupes = preview.rows.filter((r) => r.duplicate).length;
  const total = (k: string) => formatINR(chosen.filter((r) => r.kind === k).reduce((s, r) => s + toPaise(r.amount), 0));
  const submit = () => save(() => api<{ id: string; imported: number }>("imports", "POST", { filename: file, skipped: preview.rows.length - chosen.length, rows: chosen.map(({ kind, amount, date, description, categoryId }) => ({ kind, amount, date, description, categoryId })) }), {
    after: (r) => { onClose(); toast(`${r.imported} entries imported`, { action: { label: "Undo", run: () => void save(() => api(`imports/${r.id}`, "DELETE"), { done: "Import undone" }) } }); },
  });
  return (
    <>
      <p><strong className="font-semibold">{chosen.length} of {preview.rows.length} rows</strong> will be added: {total("expense")} out, {total("income")} in.{dupes > 0 && ` ${dupes} already recorded ${dupes === 1 ? "is" : "are"} left out.`}</p>
      {preview.errorCount > 0 && <details className="mt-2 text-warn"><summary>{preview.errorCount} {preview.errorCount === 1 ? "row" : "rows"} could not be read</summary><ul className="mt-1 list-disc pl-5 text-sm">{preview.errors.map((e) => <li key={e.line}>Line {e.line}: {e.reason}</li>)}</ul></details>}
      <div className="mt-4 max-h-[50dvh] overflow-auto rounded-[10px] border">
        <table className="num w-full min-w-[640px] text-left">
          <thead className="sticky top-0 z-10 bg-sunken text-sm"><tr><th className="px-3 py-2 font-medium">Add</th><th className="px-3 py-2 font-medium">Date</th><th className="px-3 py-2 font-medium">Description</th><th className="px-3 py-2 font-medium">Category</th><th className="px-3 py-2 text-right font-medium">Amount</th></tr></thead>
          <tbody>
            {preview.rows.map((r, i) => (
              <tr key={i} className={`border-t ${skip.has(i) ? "text-muted" : ""}`}>
                <td className="px-3"><input type="checkbox" className="size-5 accent-brand" aria-label={`Add ${r.description}`} checked={!skip.has(i)} onChange={() => setSkip((s) => { const n = new Set(s); if (!n.delete(i)) n.add(i); return n; })} /></td>
                <td className="whitespace-nowrap px-3 py-1.5">{formatDate(r.date)}</td>
                <td className="max-w-[230px] truncate px-3" title={r.description}>{r.description}{r.duplicate && <span className="block text-sm text-warn">Already recorded</span>}</td>
                <td className="px-3"><select aria-label={`Category for ${r.description}`} className="input !min-h-9 !py-1" value={r.categoryId} onChange={(e) => setPreview({ ...preview, rows: preview.rows.map((x, j) => (j === i ? { ...x, categoryId: e.target.value } : x)) })}><CategoryOptions kind={r.kind} /></select></td>
                <td className={`whitespace-nowrap px-3 text-right font-medium ${r.kind === "income" ? "text-good" : ""}`}>{r.kind === "income" ? "+" : ""}{formatINR(toPaise(r.amount))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-5 flex justify-end gap-2"><Button kind="quiet" onClick={() => setPreview(null)}>Choose another file</Button><Button busy={busy} disabled={!chosen.length} onClick={submit}>Import {chosen.length} {chosen.length === 1 ? "entry" : "entries"}</Button></div>
    </>
  );
}
