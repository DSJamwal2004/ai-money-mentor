import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { conversations, messages } from "@/db/schema";
import { checkFigures, collectFacts, extractFigures } from "@/lib/ai/grounding";
import type { MentorEvent, MessageMeta, Proposal } from "@/lib/ai/types";
import type { ISODate } from "@/lib/dates";
import { getProfile } from "../analytics";
import { notFound } from "../http";
import { postDue } from "../recurring";
import { listCategories } from "../transactions";
import { answerBuiltIn } from "./built-in";
import { systemPrompt } from "./prompt";
import { configuredProvider, ProviderError, type ChatMessage, type Provider } from "./providers";
import { runTool, toolDefinitions, type ToolContext, type ToolRun } from "./tools";

const MAX_ROUNDS = 8;
const HISTORY = 12;
const DEADLINE_MS = 55_000;

interface Outcome { text: string; meta: MessageMeta }
type Stored = { role: "user" | "assistant"; content: string; meta: MessageMeta | null };

function recorder(ctx: ToolContext, step: (label: string) => void) {
  const runs: ToolRun[] = [];
  return {
    runs,
    call: async (name: string, input: unknown) => {
      const r = await runTool(ctx, name, input);
      runs.push(r);
      if (r.ok) step(r.label);
      return r;
    },
    sources: () => [...new Map(runs.filter((r) => r.ok).map((r) => [r.label, { tool: r.name, label: r.label }])).values()],
  };
}

/** Numbers an answer may use: this turn's tool results, what the user typed, and figures verified in earlier answers. */
function allowedFacts(runs: ToolRun[], question: string, history: Stored[]) {
  const facts = collectFacts([question, runs.filter((r) => r.ok).map((r) => r.result)]);
  for (const h of history) for (const n of h.role === "user" ? collectFacts(h.content) : (h.meta?.facts ?? [])) facts.add(n);
  return facts;
}
/** Only figures that appear in the answer are kept for follow-ups, which keeps the stored record small. */
function usedFacts(text: string, facts: Set<number>) {
  const figures = extractFigures(text);
  return [...facts].filter((f) => f > 0 && figures.some((x) => Math.abs(x.value - f) <= x.tolerance)).slice(0, 60);
}

async function answerWithModel(provider: Provider, o: { ctx: ToolContext; name: string; question: string; history: Stored[]; step: (l: string) => void }): Promise<Outcome> {
  const rec = recorder(o.ctx, o.step);
  const signal = AbortSignal.timeout(DEADLINE_MS);
  const chat: ChatMessage[] = [...o.history.map((h): ChatMessage => ({ role: h.role, text: h.content })), { role: "user", text: o.question }];
  const system = systemPrompt({ name: o.name, today: o.ctx.today });
  let corrected = false;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const turn = await provider.turn({ system, messages: chat, tools: toolDefinitions, signal });
    chat.push({ role: "assistant", text: turn.text, native: turn.native });
    if (turn.calls.length) {
      const results = await Promise.all(turn.calls.map(async (c) => {
        const r = await rec.call(c.name, c.input);
        return { id: c.id, content: JSON.stringify(r.result), isError: !r.ok };
      }));
      chat.push({ role: "tool", results });
      continue;
    }
    if (!turn.text) throw new ProviderError("Empty answer");
    const facts = allowedFacts(rec.runs, o.question, o.history);
    const check = checkFigures(turn.text, facts);
    if (check.unverified.length && !corrected) {
      corrected = true;
      o.step("Checking the figures");
      chat.push({ role: "user", text: `[Automatic check, not from the user] These figures are not in any tool result: ${check.unverified.join(", ")}. Get them from a tool, or use calculate, or leave them out. Then write the full answer again without mentioning this check.` });
      continue;
    }
    return { text: turn.text, meta: { engine: provider.id, model: provider.model, sources: rec.sources(), check, proposals: o.ctx.proposals, facts: usedFacts(turn.text, facts) } };
  }
  throw new ProviderError("Too many tool rounds");
}

async function answerLocally(o: { ctx: ToolContext; question: string; history: Stored[]; step: (l: string) => void; fellBack?: boolean }): Promise<Outcome> {
  const rec = recorder(o.ctx, o.step);
  const previous = [...o.history].reverse().find((h) => h.role === "assistant")?.meta?.topic;
  const cats = await listCategories(o.ctx.userId);
  const reply = await answerBuiltIn(o.question, { today: o.ctx.today, categories: cats.filter((c) => c.kind === "expense").map((c) => c.name), previous }, rec.call);
  const facts = allowedFacts(rec.runs, o.question, o.history);
  return { text: reply.text, meta: { engine: "built-in", fellBack: o.fellBack, sources: rec.sources(), check: checkFigures(reply.text, facts), proposals: o.ctx.proposals, facts: usedFacts(reply.text, facts), topic: reply.topic, suggestions: reply.suggestions } };
}

export async function conversationOf(userId: string, id: string) {
  const [c] = await db.select().from(conversations).where(and(eq(conversations.id, id), eq(conversations.userId, userId)));
  if (!c) throw notFound("That conversation");
  return c;
}
export const conversationMessages = (id: string) => db.select({ id: messages.id, role: messages.role, content: messages.content, meta: messages.meta }).from(messages).where(eq(messages.conversationId, id)).orderBy(asc(messages.createdAt));
export const listConversations = (userId: string) => db.select({ id: conversations.id, title: conversations.title, updatedAt: conversations.updatedAt }).from(conversations).where(eq(conversations.userId, userId)).orderBy(desc(conversations.updatedAt)).limit(50);

/** Which engine answers this user: a model needs both a server key and the user's consent. */
export async function engineFor(userId: string) {
  const provider = configuredProvider();
  const consented = Boolean((await getProfile(userId)).aiConsentAt);
  return { provider: consented ? provider : null, available: provider ? { host: provider.host, model: provider.model } : null, consented };
}

export async function ask(o: { userId: string; name: string; question: string; conversationId?: string; today: ISODate; emit: (e: MentorEvent) => void }) {
  await postDue(o.userId, o.today);
  const conversation = o.conversationId ? await conversationOf(o.userId, o.conversationId) : null;
  const history: Stored[] = conversation
    ? (await db.select({ role: messages.role, content: messages.content, meta: messages.meta }).from(messages).where(eq(messages.conversationId, conversation.id)).orderBy(desc(messages.createdAt)).limit(HISTORY)).reverse()
    : [];
  while (history[0]?.role === "assistant") history.shift(); // providers require a user message first
  const step = (label: string) => o.emit({ type: "step", label });
  const context = (): ToolContext => ({ userId: o.userId, today: o.today, proposals: [] as Proposal[] });
  const { provider } = await engineFor(o.userId);

  let outcome: Outcome;
  if (provider) {
    try {
      outcome = await answerWithModel(provider, { ctx: context(), name: o.name, question: o.question, history, step });
    } catch (e) {
      // Logged without the question or any financial data.
      console.error(JSON.stringify({ level: "error", event: "ai_provider_failed", provider: provider.id, model: provider.model, error: (e as Error).name, detail: e instanceof ProviderError ? e.message : (e as { status?: number }).status }));
      outcome = await answerLocally({ ctx: context(), question: o.question, history, step, fellBack: true });
    }
  } else outcome = await answerLocally({ ctx: context(), question: o.question, history, step });

  const saved = await db.transaction(async (tx) => {
    const id = conversation?.id ?? (await tx.insert(conversations).values({ userId: o.userId, title: o.question.slice(0, 80) }).returning({ id: conversations.id }))[0].id;
    // clock_timestamp() keeps the two rows in order; now() is fixed for the whole transaction.
    await tx.insert(messages).values({ conversationId: id, role: "user", content: o.question, createdAt: sql`clock_timestamp()` as never });
    const [m] = await tx.insert(messages).values({ conversationId: id, role: "assistant", content: outcome.text, meta: outcome.meta, createdAt: sql`clock_timestamp()` as never }).returning({ id: messages.id });
    await tx.update(conversations).set({ updatedAt: new Date() }).where(eq(conversations.id, id));
    return { conversationId: id, messageId: m.id };
  });
  o.emit({ type: "answer", conversationId: saved.conversationId, message: { id: saved.messageId, content: outcome.text, meta: outcome.meta } });
}
