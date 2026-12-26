"use client";
import { ChevronLeft, ChevronRight, Download, Pencil, Repeat, Trash2, Upload } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { api } from "@/lib/api-client";
import { formatWeekday } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import type { listTransactions, TransactionItem } from "@/server/transactions";
import { CategoryIcon, Download as DownloadLink, Empty, PageHead } from "./bits";
import { AddEntryButton, CategoryOptions, EntryDialog, useCategories } from "./entry-form";
import { ImportDialog } from "./import-dialog";
import { toast } from "./toast";
import { buttonClass } from "./button-class";
import { Button, IconButton, useSave } from "./ui";

type Filter = { q?: string; category?: string; kind?: "income" | "expense"; from?: string; to?: string; sort?: string };

export function EntriesView({ data, filter, openImport }: { data: Awaited<ReturnType<typeof listTransactions>>; filter: Filter; openImport: boolean }) {
  const router = useRouter();
  const path = usePathname();
  const cats = useCategories();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<TransactionItem | null>(null);
  const [importing, setImporting] = useState(openImport);
  const { save } = useSave();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const active = Object.values(filter).some(Boolean);

  function go(patch: Filter & { page?: number }) {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...filter, ...patch })) if (v) next.set(k, String(v));
    start(() => router.replace(`${path}?${next}`, { scroll: Boolean(patch.page) }));
  }
  const remove = (t: TransactionItem) =>
    save(() => api(`transactions/${t.id}`, "DELETE"), {
      after: () => toast("Entry deleted", { action: { label: "Undo", run: () => void save(() => api("transactions", "POST", { kind: t.kind, amount: t.amountPaise / 100, date: t.occurredOn, description: t.description, categoryId: t.categoryId, note: t.note, method: t.method }), { done: "Entry restored" }) } }),
    });

  const days = new Map<string, TransactionItem[]>();
  for (const t of data.items) days.set(t.occurredOn, [...(days.get(t.occurredOn) ?? []), t]);
  const grouped: [string, TransactionItem[]][] = filter.sort === "largest" ? [["", data.items]] : [...days];

  return (
    <>
      <PageHead title="Entries">
        <Button kind="quiet" onClick={() => setImporting(true)}><Upload size={18} aria-hidden />Import</Button>
        <DownloadLink path="transactions/export" className={buttonClass("quiet")}><Download size={18} aria-hidden />Export</DownloadLink>
      </PageHead>

      <div role="search" className="grid grid-cols-2 gap-3 md:grid-cols-[1.6fr_1.3fr_1fr_1fr_1fr]">
        <label className="col-span-2 md:col-span-1"><span className="mb-1 block font-medium">Search</span><input type="search" className="input" placeholder="Description or note" defaultValue={filter.q} onChange={(e) => { const q = e.target.value; clearTimeout(timer.current); timer.current = setTimeout(() => go({ q }), 300); }} /></label>
        <label><span className="mb-1 block font-medium">Category</span><select className="input" value={filter.category ?? ""} onChange={(e) => go({ category: e.target.value })}><option value="">All</option><CategoryOptions kind="expense" /><optgroup label="Income"><CategoryOptions kind="income" /></optgroup>{filter.category && !cats.some((c) => c.id === filter.category) && <option value={filter.category}>Archived category</option>}</select></label>
        <label><span className="mb-1 block font-medium">Order</span><select className="input" value={filter.sort ?? "newest"} onChange={(e) => go({ sort: e.target.value === "newest" ? undefined : e.target.value })}><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="largest">Largest</option></select></label>
        <label><span className="mb-1 block font-medium">From</span><input type="date" className="input" value={filter.from ?? ""} onChange={(e) => go({ from: e.target.value })} /></label>
        <label><span className="mb-1 block font-medium">To</span><input type="date" className="input" value={filter.to ?? ""} onChange={(e) => go({ to: e.target.value })} /></label>
      </div>

      <div className="mb-3 mt-5 flex min-h-11 flex-wrap items-center justify-between gap-2 text-muted" aria-live="polite">
        <p className="num">{data.count.toLocaleString("en-IN")} {data.count === 1 ? "entry" : "entries"}: {formatINR(data.expense)} out, {formatINR(data.income)} in</p>
        {active && <Button kind="plain" onClick={() => start(() => router.replace(path))}>Clear filters</Button>}
      </div>

      <div className={`panel overflow-hidden transition-opacity ${pending ? "opacity-60" : ""}`}>
        {!data.items.length ? (
          active ? <Empty title="No entries match">Try a wider date range or a shorter search.</Empty>
          : <Empty title="No entries yet" action={<><AddEntryButton /><Button kind="quiet" onClick={() => setImporting(true)}>Import a statement</Button></>}>Add what you spent today, or import a CSV statement from your bank.</Empty>
        ) : grouped.map(([date, items]) => (
          <section key={date} aria-label={date ? formatWeekday(date) : "Largest first"}>
            {date && <h2 className="border-b bg-sunken px-4 py-2 !text-sm !font-medium text-muted sm:px-5">{formatWeekday(date)}</h2>}
            <ul className="divide-y border-b last:border-b-0">
              {items.map((t) => (
                <li key={t.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                  <CategoryIcon name={t.icon} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{t.description}</p>
                    <p className="flex items-center gap-1.5 truncate text-sm text-muted">{t.source === "recurring" && <Repeat size={13} aria-label="Recurring" />}{t.category}{t.note && <span className="truncate">({t.note})</span>}</p>
                  </div>
                  <p className={`num shrink-0 font-semibold ${t.kind === "income" ? "text-good" : ""}`}>{t.kind === "income" ? "+" : ""}{formatINR(t.amountPaise)}</p>
                  <div className="-mr-2 flex shrink-0">
                    <IconButton label={`Edit ${t.description}`} onClick={() => setEditing(t)}><Pencil size={17} aria-hidden /></IconButton>
                    <IconButton label={`Delete ${t.description}`} onClick={() => remove(t)} className="max-sm:hidden"><Trash2 size={17} aria-hidden /></IconButton>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {data.pages > 1 && (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-center gap-3">
          <IconButton label="Previous page" disabled={data.page <= 1} onClick={() => go({ page: data.page - 1 })} className="disabled:opacity-40"><ChevronLeft size={20} aria-hidden /></IconButton>
          <span className="num text-muted">Page {data.page} of {data.pages}</span>
          <IconButton label="Next page" disabled={data.page >= data.pages} onClick={() => go({ page: data.page + 1 })} className="disabled:opacity-40"><ChevronRight size={20} aria-hidden /></IconButton>
        </nav>
      )}
      <EntryDialog open={editing !== null} entry={editing} onClose={() => setEditing(null)} onDelete={editing ? () => { void remove(editing); setEditing(null); } : undefined} />
      <ImportDialog open={importing} onClose={() => { setImporting(false); if (openImport) router.replace(path); }} />
    </>
  );
}
