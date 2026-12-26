import { today } from "@/lib/dates";
import { chatSchema } from "@/lib/schemas";
import type { MentorEvent } from "@/lib/ai/types";
import { ask, conversationOf } from "@/server/ai/mentor";
import { ApiError, route } from "@/server/http";
import { limit } from "@/server/rate-limit";

export const maxDuration = 60;

/** Server-sent events: a "step" for each lookup, then one "answer". The answer is sent whole, after its figures are checked. */
export const POST = route({ body: chatSchema, limit: { name: "mentor", max: 15, seconds: 60 } }, async ({ body, session, userId }) => {
  const daily = await limit(`mentor-day:${userId}`, Number(process.env.AI_DAILY_LIMIT ?? 100), 86_400);
  if (!daily.ok) throw new ApiError(429, "daily_limit", "You have reached today's limit for the mentor. It resets within a day.");
  if (body.conversationId) await conversationOf(userId, body.conversationId);
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const emit = (e: MentorEvent) => {
        if (!open) return;
        try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`)); } catch { open = false; } // the reader left; the answer is still saved
      };
      try {
        await ask({ userId, name: session.user.name, question: body.question, conversationId: body.conversationId, today: today(), emit });
      } catch (e) {
        console.error(JSON.stringify({ level: "error", event: "mentor_failed", error: (e as Error).name }));
        emit({ type: "error", message: "The mentor could not answer just now. Try again in a moment." });
      }
      if (open) try { controller.close(); } catch { /* already closed */ }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
});
