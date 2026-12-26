import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { passwordChange } from "@/lib/schemas";
import { audit } from "@/server/audit";
import { checkPassword, endOtherSessions, hashPassword } from "@/server/auth";
import { ApiError, route } from "@/server/http";

export const POST = route({ body: passwordChange, limit: { name: "password", max: 10, seconds: 3600 } }, async ({ body, session, userId }) => {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!(await checkPassword(user.passwordHash, body.current))) throw new ApiError(422, "invalid", "Your current password is not right.", { current: "This is not your current password" });
  await db.update(users).set({ passwordHash: await hashPassword(body.next) }).where(eq(users.id, userId));
  await endOtherSessions(userId, session.id);
  await audit(userId, "password.changed");
});
