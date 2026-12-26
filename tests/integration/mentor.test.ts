import { createServer, type Server } from "node:http";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as chat from "@/app/api/v1/mentor/chat/route";
import * as conversation from "@/app/api/v1/mentor/conversations/[id]/route";
import * as profile from "@/app/api/v1/profile/route";
import { closeDb, db } from "@/db";
import { categories, transactions, users } from "@/db/schema";
import type { MentorEvent } from "@/lib/ai/types";
import { runTool, TOOLS, toolDefinitions } from "@/server/ai/tools";
import { createSession, createUser, sessionCookie } from "@/server/auth";
import { createDemo } from "@/server/demo";
import { ask } from "@/server/ai/mentor";
import { postDue } from "@/server/recurring";
import { Client, signedUp } from "./helpers";

const T = "2026-12-20";
let demoId: string;
beforeAll(async () => { demoId = (await createDemo(T)).id; });
afterAll(closeDb);

type Answer = Extract<MentorEvent, { type: "answer" }>;
async function put(question: string, conversationId?: string, userId = demoId) {
  const events: MentorEvent[] = [];
  await ask({ userId, name: "Demo", question, conversationId, today: T, emit: (e) => events.push(e) });
  const answer = events.at(-1) as Answer;
  expect(answer.type).toBe("answer");
  return { ...answer.message, conversationId: answer.conversationId, steps: events.filter((e) => e.type === "step") };
}

describe("built-in engine", () => {
  const questions: [string, RegExp, string | null][] = [
    ["How am I doing this month?", /left to spend|over your income/, "get_month_overview"],
    ["Where does my money go?", /Rent and housing/, "get_spending_breakdown"],
    ["How much did I spend on food last month?", /eating out in November 2026/i, "search_transactions"],
    ["how much on swiggy last 3 months", /Swiggy over the last 3 months/, "search_transactions"],
    ["Compare this month with last month", /by the same day last month/, "compare_spending"],
    ["Show me my unusual spending", /Croma headphones/, "find_unusual_spending"],
    ["How are my budgets?", /budget/i, "get_budgets"],
    ["How are my goals?", /Emergency fund.*Ladakh trip/s, "get_goals"],
    ["What is due soon?", /Rent/, "get_upcoming_payments"],
    ["What is my money health score?", /out of 100/, "get_health_score"],
    ["What is the fastest way to clear my debts?", /Credit card balance/, "plan_debt_payoff"],
    ["How can I spend less?", /20% cut/, "simulate_spending_change"],
    ["What if I cut eating out by 30%?", /frees/, "simulate_spending_change"],
    ["Can I afford a ₹5,000 jacket?", /left/, "get_month_overview"],
    ["EMI on 10 lakh at 10% for 10 years", /₹13,215/, "calculate_loan"],
    ["If I save 5000 a month for 10 years at 8%", /₹9,/, "project_savings"],
    ["tax on 12.76 lakh salary", /₹1,040/, "compare_tax_regimes"],
    ["What is an emergency fund?", /3 to 6 months/, "explain_concept"],
    ["How is my cash flow over the last 6 months", /Month by month/, "get_cash_flow"],
    ["What did I earn last month?", /received/, "search_transactions"],
    ["What was my biggest expense this month?", /largest/, "search_transactions"],
    ["Which mutual fund should I buy?", /can't recommend/, null],
    ["What stocks should I buy?", /can't recommend/, null],
    ["What is a SIP?", /fixed amount/, "explain_concept"],
    ["sing me a song", /didn't follow/, null],
  ];
  it.each(questions)("%s", async (q, expected, tool) => {
    const a = await put(q);
    expect(a.content).toMatch(expected);
    expect(a.content).not.toMatch(/NaN|undefined|null|Infinity|\[object/);
    expect(a.meta.check.unverified).toEqual([]);
    if (tool) expect(a.meta.sources.map((s) => s.tool)).toContain(tool);
    else expect(a.meta.sources).toEqual([]);
  });
  it("matches the database exactly", async () => {
    const a = await put("How much did I spend on food last month?");
    const rows = await db.select({ p: transactions.amountPaise, d: transactions.occurredOn }).from(transactions).innerJoin(categories, eq(categories.id, transactions.categoryId)).where(eq(transactions.userId, demoId)).then((r) => r);
    const eating = await db.select({ p: transactions.amountPaise, d: transactions.occurredOn, n: categories.name }).from(transactions).innerJoin(categories, eq(categories.id, transactions.categoryId)).where(eq(transactions.userId, demoId));
    const total = eating.filter((r) => r.n === "Eating out" && r.d.startsWith("2026-11")).reduce((s, r) => s + r.p, 0) / 100;
    expect(rows.length).toBeGreaterThan(0);
    expect(a.content).toContain(`₹${total.toLocaleString("en-IN")}`);
  });
  it("follows up without repeating the subject", async () => {
    const first = await put("How much did I spend on groceries this month?");
    const second = await put("and last month?", first.conversationId);
    expect(second.content).toMatch(/groceries in November 2026/i);
    const third = await put("what about shopping?", first.conversationId);
    expect(third.content).toMatch(/shopping in November|shopping .*Nov/i);
  });
  it("counts back from the month it was just talking about", async () => {
    const first = await put("How much did I spend on eating out last month?");
    expect(first.content).toMatch(/in November 2026/);
    expect((await put("and the month before?", first.conversationId)).content).toMatch(/eating out in October 2026/);
    expect((await put("and the month before?", first.conversationId)).content).toMatch(/eating out in September 2026/);
  });
  it("suggests a budget from real averages when asked for one", async () => {
    const a = await put("Suggest a budget for shopping");
    expect(a.meta.proposals).toHaveLength(1);
    expect(a.meta.proposals[0]).toMatchObject({ type: "budget", category: "Shopping" });
    expect((await put("Set a budget of 5000 for shopping")).meta.proposals[0]).toMatchObject({ limit: 5000 });
  });
  it("offers a budget as a card, without saving it", async () => {
    const a = await put("How can I spend less?");
    expect(a.meta.proposals[0]).toMatchObject({ type: "budget" });
  });
  it("copes with an empty account", async () => {
    const { user } = await db.transaction((tx) => createUser(tx, { email: `empty-${Date.now()}@example.com`, name: "E", passwordHash: "x" }));
    for (const [q] of questions) {
      const a = await put(q, undefined, user.id);
      expect(a.content, q).not.toMatch(/NaN|undefined|null|Infinity/);
      expect(a.meta.check.unverified, q).toEqual([]);
    }
  });
});

describe("tools", () => {
  it("publish valid schemas and never accept a user id", () => {
    expect(new Set(TOOLS.map((t) => t.name)).size).toBe(TOOLS.length);
    for (const t of toolDefinitions) { expect(t.schema.type).toBe("object"); expect(JSON.stringify(t.schema)).not.toMatch(/user_?id/i); }
  });
  it("turn bad arguments into messages instead of failing", async () => {
    const ctx = { userId: demoId, today: T, proposals: [] };
    expect(await runTool(ctx, "nope", {})).toMatchObject({ ok: false });
    expect(await runTool(ctx, "get_spending_breakdown", { from: "yesterday", to: T })).toMatchObject({ ok: false });
    expect((await runTool(ctx, "search_transactions", { category: "Yachts" })).result).toMatchObject({ error: expect.stringContaining("Categories: ") });
  });
});

/** A stand-in model that replies from a script and records what it was sent. */
let server: Server;
let script: ((body: Record<string, unknown>) => { status?: number; json: unknown })[] = [];
let seen: { path: string; auth: string; body: Record<string, any> }[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
let base = "";
beforeAll(async () => {
  server = createServer((req, res) => {
    let data = "";
    req.on("data", (d) => (data += d)).on("end", () => {
      const body = JSON.parse(data);
      seen.push({ path: req.url!, auth: String(req.headers.authorization ?? req.headers["x-api-key"]), body });
      const next = script.shift()?.(body) ?? { status: 500, json: { error: "script ended" } };
      res.writeHead(next.status ?? 200, { "content-type": "application/json" }).end(JSON.stringify(next.json));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(() => new Promise((r) => server.close(r)));
afterEach(() => { vi.unstubAllEnvs(); script = []; seen = []; });

const openai = {
  use: () => { vi.stubEnv("AI_PROVIDER", "openai-compatible"); vi.stubEnv("AI_API_KEY", "k-test"); vi.stubEnv("AI_MODEL", "stub"); vi.stubEnv("AI_BASE_URL", `${base}/v1`); },
  text: (content: string) => () => ({ json: { choices: [{ finish_reason: "stop", message: { role: "assistant", content } }] } }),
  tool: (name: string, args: object) => () => ({ json: { choices: [{ finish_reason: "tool_calls", message: { role: "assistant", content: null, signature: "keep-me", tool_calls: [{ id: "c1", type: "function", function: { name, arguments: JSON.stringify(args) } }] } }] } }),
};
const anthropic = {
  use: () => { vi.stubEnv("AI_PROVIDER", "anthropic"); vi.stubEnv("AI_API_KEY", "k-test"); vi.stubEnv("ANTHROPIC_API_URL", base); },
  msg: (content: object[], stop_reason: string) => () => ({ json: { id: "m", type: "message", role: "assistant", model: "claude-opus-5-6", content, stop_reason, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } }),
};
const consent = (on: boolean) => db.transaction(async (tx) => { const { profiles } = await import("@/db/schema"); await tx.update(profiles).set({ aiConsentAt: on ? new Date() : null }).where(eq(profiles.userId, demoId)); });

describe("with a language model", () => {
  beforeAll(() => consent(true));
  it("runs tools, replays the provider's message unchanged and answers", async () => {
    openai.use();
    script = [
      openai.tool("calculate", { expression: "1200*12" }),
      (body) => {
        const tool = (body.messages as { role: string; content: string }[]).at(-1)!;
        return openai.text(`That is ₹${JSON.parse(tool.content).result.toLocaleString("en-IN")} a year.`)();
      },
    ];
    const a = await put("What is ₹1,200 a month over a year?");
    expect(a.content).toBe("That is ₹14,400 a year.");
    expect(a.meta).toMatchObject({ engine: "openai-compatible", model: "stub", check: { figures: 1, unverified: [] }, sources: [{ tool: "calculate" }] });
    expect(seen[0]).toMatchObject({ path: "/v1/chat/completions", auth: "Bearer k-test" });
    expect(seen[1].body.messages.at(-2).signature).toBe("keep-me");
    expect(seen[0].body.tools.length).toBe(TOOLS.length);
  });
  it("sends invented figures back once and keeps the corrected answer", async () => {
    openai.use();
    script = [openai.text("You spent ₹77,777 on food."), openai.text("I don't have that figure yet.")];
    const a = await put("How much on food?");
    expect(seen[1].body.messages.at(-1).content).toContain("₹77,777");
    expect(a.content).toBe("I don't have that figure yet.");
  });
  it("marks figures that stay unverified", async () => {
    openai.use();
    script = [openai.text("You spent ₹77,777."), openai.text("Truly ₹77,777.")];
    expect((await put("How much on food?")).meta.check.unverified).toEqual(["₹77,777"]);
  });
  it.each([
    ["an HTTP error", () => ({ status: 429, json: {} })],
    ["a cut-off answer", () => ({ json: { choices: [{ finish_reason: "length", message: { content: "You sp" } }] } })],
    ["an unexpected shape", () => ({ json: { hello: 1 } })],
    ["an empty answer", () => ({ json: { choices: [{ finish_reason: "stop", message: { content: "" } }] } })],
  ])("falls back to the built-in engine on %s", async (_, reply) => {
    openai.use();
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    script = [reply];
    const a = await put("Where does my money go?");
    expect(a.meta).toMatchObject({ engine: "built-in", fellBack: true });
    expect(a.content).toMatch(/Rent and housing/);
  });
  it("stops a model that only calls tools", async () => {
    openai.use();
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    script = Array(20).fill(openai.tool("get_goals", {}));
    expect((await put("How are my goals?")).meta.fellBack).toBe(true);
    expect(seen.length).toBe(8);
  });
  it("speaks the Anthropic format, thinking blocks included", async () => {
    anthropic.use();
    const thinking = { type: "thinking", thinking: "", signature: "sig" };
    script = [anthropic.msg([thinking, { type: "tool_use", id: "t1", name: "calculate", input: { expression: "10*3" } }], "tool_use"), anthropic.msg([{ type: "text", text: "It is ₹30." }], "end_turn")];
    const a = await put("What is three times ₹10?");
    expect(a).toMatchObject({ content: "It is ₹30.", meta: { engine: "claude", model: "claude-opus-5-6" } });
    expect(seen[1].path).toContain("/v1/messages");
    expect(seen[1].body.messages.at(-2).content[0]).toMatchObject(thinking);
    expect(seen[1].body.messages.at(-1).content[0]).toMatchObject({ type: "tool_result", tool_use_id: "t1" });
  });
  it("falls back when Claude declines", async () => {
    anthropic.use();
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    script = [anthropic.msg([], "refusal")];
    expect((await put("How are my goals?")).meta.fellBack).toBe(true);
  });
  it("sends nothing to a provider without consent", async () => {
    openai.use();
    await consent(false);
    expect((await put("Where does my money go?")).meta).toMatchObject({ engine: "built-in" });
    expect(seen).toEqual([]);
    await consent(true);
  });
});

describe("chat endpoint", () => {
  it("streams steps and a saved answer, and keeps conversations private", async () => {
    const c = new Client();
    const [u] = await db.select().from(users).where(eq(users.id, demoId));
    await db.update(users).set({ demoExpiresAt: new Date(Date.now() + 1e7) }).where(eq(users.id, demoId));
    c.cookie = sessionCookie(new Request("http://localhost"), await createSession({ ...u, demoExpiresAt: new Date(Date.now() + 1e7) }, null)).split(";")[0];
    await postDue(demoId, T);
    const res = await c.raw(chat.POST, { body: { question: "How are my goals?" } });
    expect(res.headers.get("content-type")).toBe("text/event-stream");
    const events = (await res.text()).trim().split("\n\n").map((l) => JSON.parse(l.slice(6)) as MentorEvent);
    expect(events.map((e) => e.type)).toEqual(["step", "answer"]);
    const id = (events[1] as Answer).conversationId;
    expect((await c.call(conversation.GET, { id })).body.messages).toHaveLength(2);
    const other = await signedUp();
    expect((await other.c.call(chat.POST, { body: { question: "hi", conversationId: id } })).status).toBe(404);
    expect((await other.c.call(profile.PATCH, { method: "PATCH", body: { aiConsent: true } })).status).toBe(200);
  });
});
