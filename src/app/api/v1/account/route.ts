import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { checkPassword, sessionCookie } from "@/server/auth";
import { ApiError, json, route } from "@/server/http";

/** Deletes the user. Every other table references it with ON DELETE CASCADE, so nothing is left behind. */
export const DELETE = route({ body: z.object({ password: z.string().max(200).optional() }), limit: { name: "delete-account", max: 5, seconds: 3600 } }, async ({ req, body, session, userId }) => {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!session.user.demo && !(await checkPassword(user.passwordHash, body.password ?? ""))) throw new ApiError(422, "invalid", "The password is not right.", { password: "The password is not right" });
  await db.delete(users).where(eq(users.id, userId));
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(req, null) });
});
