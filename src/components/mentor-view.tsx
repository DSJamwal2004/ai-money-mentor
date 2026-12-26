"use client";
import { ArrowUp, Check, CircleCheck, History, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { MentorEvent, MessageMeta, Proposal } from "@/lib/ai/types";
import { api, ApiFailure } from "@/lib/api-client";
import { formatDate, monthOf, today } from "@/lib/dates";
import { formatWhole, toPaise } from "@/lib/money";
import { PageHead } from "./bits";
import { toast } from "./toast";
import { Button, Dialog, IconButton, useSave } from "./ui";

interface Message { id: string; role: "user" | "assistant"; content: string; meta: MessageMeta | null }
interface Props { history: { id: string; title: string }[]; starters: string[]; engine: { available: { host: string; model: string } | null; consented: boolean }; ask?: string }

export function MentorView({ history, starters, engine, ask }: Props) {
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversation, setConversation] = useState<string>();
  const [text, setText] = useState(ask ?? "");
  const [steps, setSteps] = useState<string[]>([]);
  const [waiting, setWaiting] = useState(false);
  const [failed, setFailed] = useState<{ question: string; reason: string } | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const { save, busy } = useSave();
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const abort = useRef<AbortController>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [messages, steps, failed]);
  useEffect(() => () => abort.current?.abort(), []);

  async function send(question: string) {
    const q = question.trim();
    if (!q || waiting) return;
    setText("");
    setFailed(null);
    setSteps([]);
    setWaiting(true);
    setMessages((m) => [...m, { id: `q-${m.length}`, role: "user", content: q, meta: null }]);
    abort.current = new AbortController();
    const { signal } = abort.current;
    try {
      const res = await fetch("/api/v1/mentor/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: q, conversationId: conversation }), signal });
      if (!res.ok || !res.body) {
        const e = await res.json().catch(() => null);
        if (res.status === 401) return window.location.assign("/login");
        throw new ApiFailure(e?.error?.message ?? "The mentor could not answer just now.", res.status, "");
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let answered = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        for (let at = buffer.indexOf("\n\n"); at >= 0; at = buffer.indexOf("\n\n")) {
          const event = JSON.parse(buffer.slice(0, at).replace(/^data: /, "")) as MentorEvent;
          buffer = buffer.slice(at + 2);
          if (event.type === "step") setSteps((s) => (s.includes(event.label) ? s : [...s, event.label]));
          else if (event.type === "error") throw new ApiFailure(event.message, 500, "");
          else {
            answered = true;
            setConversation(event.conversationId);
            setMessages((m) => [...m, { ...event.message, role: "assistant" }]);
          }
        }
      }
      if (!answered) throw new ApiFailure("The connection closed before the answer arrived.", 0, "");
      router.refresh();
    } catch (e) {
      if (signal.aborted) return;
      setMessages((m) => m.slice(0, -1));
      setFailed({ question: q, reason: e instanceof ApiFailure ? e.message : "The connection was lost." });
    } finally {
      setWaiting(false);
      setSteps([]);
    }
  }
  function fresh() { abort.current?.abort(); setMessages([]); setConversation(undefined); setFailed(null); setWaiting(false); setShowHistory(false); box.current?.focus(); }
  async function openChat(id: string) {
    try {
      const c = await api<{ id: string; messages: Message[] }>(`mentor/conversations/${id}`);
      setMessages(c.messages);
      setConversation(id);
      setFailed(null);
      setShowHistory(false);
    } catch (e) { toast(e instanceof ApiFailure ? e.message : "That conversation could not be opened.", { bad: true }); }
  }
  const last = messages.at(-1);
  const ideas = !waiting && last?.role === "assistant" ? (last.meta?.suggestions ?? []) : [];

  return (
    <div className="flex min-h-[calc(100dvh-13rem)] flex-col lg:min-h-[calc(100dvh-6rem)]">
      <PageHead title="Mentor">
        {history.length > 0 && <Button kind="quiet" onClick={() => setShowHistory(true)}><History size={18} aria-hidden />History</Button>}
        {messages.length > 0 && <Button kind="quiet" onClick={fresh}><Plus size={18} aria-hidden />New chat</Button>}
      </PageHead>

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col">
        <div className="flex-1 space-y-6" role="log" aria-label="Conversation" aria-live="polite">
          {messages.length === 0 && !failed && (
            <div>
              <h2 className="!text-2xl">Ask about your own money</h2>
              <p className="mt-2 max-w-[60ch] text-muted">Each answer is worked out from your entries, budgets and goals, and shows which records it used. The mentor can suggest a budget or a goal, and nothing changes until you confirm it.</p>
              <ul className="mt-6 grid gap-2 sm:grid-cols-2">{starters.map((s) => <li key={s}><button type="button" onClick={() => send(s)} className="panel min-h-14 w-full px-4 py-3 text-left font-medium transition-colors hover:border-brand">{s}</button></li>)}</ul>
              <Engine engine={engine} />
            </div>
          )}
          {messages.map((m) => m.role === "user"
            ? <p key={m.id} className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-on-brand">{m.content}</p>
            : <Answer key={m.id} m={m} />)}
          {waiting && <div className="text-muted">{(steps.length ? steps : ["Reading your question"]).map((s, i, all) => <p key={s} className="animate-fade flex items-center gap-2 py-0.5">{i < all.length - 1 ? <Check size={16} aria-hidden className="text-good" /> : <span aria-hidden className="mx-1 size-2 animate-pulse rounded-full bg-marigold" />}{s}</p>)}</div>}
          {failed && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-bad-tint px-4 py-3 text-bad"><span>{failed.reason}</span><Button kind="quiet" onClick={() => send(failed.question)}>Ask again</Button></div>}
          {ideas.length > 0 && <ul className="flex flex-wrap gap-2">{ideas.map((s) => <li key={s}><button type="button" onClick={() => send(s)} className="min-h-10 rounded-full border bg-surface px-4 py-1.5 font-medium text-brand transition-colors hover:border-brand">{s}</button></li>)}</ul>}
          <div ref={end} className="h-px scroll-mb-40" />
        </div>

        <form onSubmit={(e: FormEvent) => { e.preventDefault(); void send(text); }} className="sticky bottom-[72px] mt-6 bg-page pb-2 pt-3 lg:bottom-0 lg:pb-4">
          <div className="flex items-end gap-2 rounded-2xl border border-muted/60 bg-surface p-2 focus-within:border-brand focus-within:ring-1 focus-within:ring-brand">
            <label htmlFor="question" className="sr-only">Your question</label>
            <textarea id="question" ref={box} rows={1} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="How much did I spend on food last month?" className="field-sizing-content max-h-40 min-h-11 flex-1 resize-none bg-transparent px-2.5 py-2.5 !outline-none placeholder:text-muted" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(text); } }} />
            <Button type="submit" aria-label="Send" busy={waiting} disabled={!text.trim()} className="!size-11 !p-0"><ArrowUp size={20} aria-hidden /></Button>
          </div>
          <p className="mt-2 text-center text-sm text-muted">Educational information, not financial advice. Check important decisions with a qualified adviser.</p>
        </form>
      </div>

      <Dialog open={showHistory} title="Past conversations" onClose={() => setShowHistory(false)}>
        {history.length ? <ul className="-mx-2">{history.map((h) => <li key={h.id} className="flex items-center"><button type="button" onClick={() => openChat(h.id)} className="min-h-11 min-w-0 flex-1 truncate rounded-lg px-2 text-left hover:bg-tint">{h.title}</button><IconButton label={`Delete ${h.title}`} disabled={busy} onClick={() => save(() => api(`mentor/conversations/${h.id}`, "DELETE"), { done: "Conversation deleted", after: () => { if (h.id === conversation) fresh(); } })}><Trash2 size={17} aria-hidden /></IconButton></li>)}</ul> : <p className="text-muted">No conversations yet.</p>}
      </Dialog>
    </div>
  );
}

function Engine({ engine }: { engine: Props["engine"] }) {
  const { save, busy } = useSave();
  if (!engine.available || engine.consented) return null;
  return (
    <section className="mt-6 rounded-[14px] bg-tint p-5">
      <h3>Answers currently come from built-in rules</h3>
      <p className="mt-1 max-w-[62ch]">For open questions you can turn on a language model. The records needed for a question, such as amounts, descriptions and your first name, are then sent to {engine.available.host}. You can turn it off again in Settings.</p>
      <Button className="mt-4" busy={busy} onClick={() => save(() => api("profile", "PATCH", { aiConsent: true }), { done: "Language model turned on" })}>Turn on the language model</Button>
    </section>
  );
}

function Answer({ m }: { m: Message }) {
  const meta = m.meta;
  const bad = meta?.check.unverified ?? [];
  return (
    <article className="max-w-[72ch]">
      <Prose text={m.content} />
      {meta?.proposals.map((p, i) => <ProposalCard key={i} p={p} />)}
      {bad.length > 0 && <p className="mt-3 flex gap-2 rounded-[10px] bg-warn-tint px-3 py-2 text-warn"><TriangleAlert size={18} aria-hidden className="mt-0.5 shrink-0" /><span>Not found in your records or in a calculation: {bad.join(", ")}. Check before relying on {bad.length === 1 ? "it" : "them"}.</span></p>}
      {meta && (meta.sources.length > 0 || meta.fellBack) && (
        <details className="mt-2 text-sm text-muted">
          <summary className="flex w-fit items-center gap-1.5 py-1">{bad.length === 0 && meta.check.figures > 0 && <CircleCheck size={15} aria-hidden className="text-good" />}{meta.check.figures > 0 && bad.length === 0 ? "Figures match your records" : "How this was answered"}</summary>
          {meta.sources.length > 0 && <ul className="mt-1 list-disc pl-5">{meta.sources.map((s) => <li key={s.label}>{s.label}</li>)}</ul>}
          <p className="mt-1">{meta.engine === "built-in" ? "Answered by the built-in rules, without a language model." : `Written by ${meta.model}. Every rupee amount and percentage was compared with the records above.`}{meta.fellBack && " The language model was not available."}</p>
        </details>
      )}
    </article>
  );
}

function ProposalCard({ p }: { p: Proposal }) {
  const { save, busy } = useSave();
  const [done, setDone] = useState(false);
  const accept = () => save(() => p.type === "budget" ? api("budgets", "PUT", { categoryId: p.categoryId, month: monthOf(today()), limit: p.limit }) : api("goals", "POST", { name: p.name, target: p.target, targetDate: p.targetDate, kind: /emergency/i.test(p.name) ? "emergency" : "other" }), { done: p.type === "budget" ? "Budget saved" : "Goal created", after: () => setDone(true) });
  return (
    <div className="panel mt-4 flex flex-wrap items-center justify-between gap-4 p-4">
      <div className="min-w-0 flex-1 basis-60">
        <h3>{p.type === "budget" ? `${p.category} budget: ${formatWhole(toPaise(p.limit))} a month` : `${p.name}: ${formatWhole(toPaise(p.target))}${p.targetDate ? ` by ${formatDate(p.targetDate)}` : ""}`}</h3>
        <p className="mt-0.5 text-muted">{p.reason}{p.type === "budget" && p.current ? ` The limit is ${formatWhole(toPaise(p.current))} now.` : ""}</p>
      </div>
      {done ? <span className="inline-flex items-center gap-1.5 font-semibold text-good"><CircleCheck size={18} aria-hidden />Saved</span> : <Button busy={busy} onClick={accept}>{p.type === "budget" ? "Set this budget" : "Create this goal"}</Button>}
    </div>
  );
}

/** A small, safe subset of Markdown: paragraphs, lists and bold. Text is never inserted as HTML. */
function Prose({ text }: { text: string }) {
  const inline = (s: string): ReactNode[] => s.split(/(\*\*[^*]+\*\*)/g).map((t, i) => (t.startsWith("**") && t.endsWith("**") && t.length > 4 ? <strong key={i} className="font-semibold">{t.slice(2, -2)}</strong> : t));
  const blocks: { type: "p" | "ul" | "ol" | "h"; lines: string[] }[] = [];
  let gap = true;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) { gap = true; continue; }
    const item = /^([-*•]|\d+[.)])\s+(.*)$/.exec(line);
    const head = /^#{1,4}\s+(.*)$/.exec(line);
    const type = head ? "h" : item ? (/\d/.test(item[1]) ? "ol" : "ul") : "p";
    const prev = blocks.at(-1);
    if (prev && prev.type === type && type !== "h" && !(type === "p" && gap)) prev.lines.push(item ? item[2] : line);
    else blocks.push({ type, lines: [head ? head[1] : item ? item[2] : line] });
    gap = false;
  }
  return (
    <div className="space-y-3">
      {blocks.map((b, i) => {
        if (b.type === "p") return <p key={i}>{b.lines.flatMap((l, j) => (j ? [<br key={`b${j}`} />, ...inline(l)] : inline(l)))}</p>;
        if (b.type === "h") return <h3 key={i}>{inline(b.lines[0])}</h3>;
        const List = b.type;
        return <List key={i} className={`space-y-1 pl-5 ${b.type === "ul" ? "list-disc" : "list-decimal"}`}>{b.lines.map((l, j) => <li key={j}>{inline(l)}</li>)}</List>;
      })}
    </div>
  );
}
