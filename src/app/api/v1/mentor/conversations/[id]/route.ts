import { eq } from "drizzle-orm";
import { db } from "@/db";
import { conversations } from "@/db/schema";
import { conversationMessages, conversationOf } from "@/server/ai/mentor";
import { route } from "@/server/http";

export const GET = route({}, async ({ params, userId }) => {
  const c = await conversationOf(userId, params.id);
  return { id: c.id, title: c.title, messages: await conversationMessages(c.id) };
});
export const DELETE = route({}, async ({ params, userId }) => {
  const c = await conversationOf(userId, params.id);
  await db.delete(conversations).where(eq(conversations.id, c.id));
});
