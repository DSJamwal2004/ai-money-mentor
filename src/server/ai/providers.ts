import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

export interface ToolCall { id: string; name: string; input: unknown }
export type ChatMessage =
  | { role: "user"; text: string }
  /** `native` is the provider's own message, replayed unchanged so reasoning blocks and signatures survive. */
  | { role: "assistant"; text: string; native?: unknown }
  | { role: "tool"; results: { id: string; content: string; isError: boolean }[] };
export interface TurnInput {
  system: string;
  messages: ChatMessage[];
  tools: { name: string; description: string; schema: Record<string, unknown> }[];
  signal: AbortSignal;
}
export interface Turn { text: string; calls: ToolCall[]; native: unknown }
export interface Provider {
  id: "claude" | "openai-compatible";
  model: string;
  /** Shown to the user when asking for consent. */
  host: string;
  turn(input: TurnInput): Promise<Turn>;
}
/** The model declined, was cut off or answered with nothing usable. The caller falls back to the built-in engine. */
export class ProviderError extends Error {}

const MAX_TOKENS = 8_000;

function claude(apiKey: string, model: string): Provider {
  const client = new Anthropic({ apiKey, baseURL: process.env.ANTHROPIC_API_URL || "https://api.anthropic.com", maxRetries: 1 });
  const effort = process.env.AI_EFFORT as "low" | "medium" | "high" | undefined;
  return {
    id: "claude", model, host: "Anthropic",
    async turn({ system, messages, tools, signal }) {
      const response = await client.messages.create({
        model, max_tokens: MAX_TOKENS, system,
        cache_control: { type: "ephemeral" },
        ...(effort ? { output_config: { effort } } : {}),
        tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.schema as Anthropic.Tool.InputSchema })),
        messages: messages.map((m): Anthropic.MessageParam =>
          m.role === "user" ? { role: "user", content: m.text }
          : m.role === "assistant" ? { role: "assistant", content: (m.native as Anthropic.ContentBlockParam[]) ?? m.text }
          : { role: "user", content: m.results.map((r) => ({ type: "tool_result" as const, tool_use_id: r.id, content: r.content, is_error: r.isError })) }),
      }, { signal });
      // Any other stop can leave a cut-off answer or a tool call that must not run.
      if (response.stop_reason !== "end_turn" && response.stop_reason !== "tool_use") throw new ProviderError(`Stopped: ${response.stop_reason}`);
      return {
        text: response.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("\n").trim(),
        calls: response.stop_reason === "tool_use" ? response.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use").map((b) => ({ id: b.id, name: b.name, input: b.input })) : [],
        native: response.content,
      };
    },
  };
}

const Completion = z.object({
  choices: z.array(z.object({
    finish_reason: z.string().nullish(),
    message: z.looseObject({
      content: z.string().nullish(),
      tool_calls: z.array(z.looseObject({ id: z.string(), function: z.looseObject({ name: z.string(), arguments: z.string() }) })).nullish(),
    }),
  })).min(1),
});

/** Any service with a /chat/completions endpoint and tool calling: Groq, Gemini, OpenRouter, a local Ollama. */
function openAICompatible(apiKey: string, model: string, baseUrl: string): Provider {
  return {
    id: "openai-compatible", model, host: new URL(baseUrl).host,
    async turn({ system, messages, tools, signal }) {
      const res = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST", signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model, max_tokens: MAX_TOKENS,
          tools: tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.schema } })),
          messages: [{ role: "system", content: system }, ...messages.flatMap((m) =>
            m.role === "user" ? [{ role: "user", content: m.text }]
            : m.role === "assistant" ? [m.native ?? { role: "assistant", content: m.text }]
            : m.results.map((r) => ({ role: "tool", tool_call_id: r.id, content: r.content })))],
        }),
      });
      if (!res.ok) throw new ProviderError(`HTTP ${res.status}`);
      const parsed = Completion.safeParse(await res.json());
      if (!parsed.success) throw new ProviderError("Unexpected response shape");
      const { message, finish_reason } = parsed.data.choices[0];
      if (finish_reason === "length" || finish_reason === "content_filter") throw new ProviderError(`Stopped: ${finish_reason}`);
      return {
        text: message.content?.trim() ?? "",
        calls: (message.tool_calls ?? []).map((c) => {
          let input: unknown;
          try { input = JSON.parse(c.function.arguments || "{}"); } catch { input = null; }
          return { id: c.id, name: c.function.name, input };
        }),
        native: { role: "assistant", ...message },
      };
    },
  };
}

/** Null means no model is configured and the built-in engine answers everything. */
export function configuredProvider(): Provider | null {
  const kind = process.env.AI_PROVIDER;
  const key = process.env.AI_API_KEY;
  if (!kind || kind === "none") return null;
  if (kind === "anthropic" && key) return claude(key, process.env.AI_MODEL || "claude-opus-5-6");
  if (kind === "openai-compatible" && key && process.env.AI_MODEL && URL.canParse(process.env.AI_BASE_URL ?? "")) return openAICompatible(key, process.env.AI_MODEL, process.env.AI_BASE_URL!);
  console.warn(JSON.stringify({ level: "warn", event: "ai_misconfigured", provider: kind }));
  return null;
}
