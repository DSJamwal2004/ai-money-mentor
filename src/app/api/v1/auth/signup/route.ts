import { db } from "@/db";
import { signupSchema } from "@/lib/schemas";
import { audit } from "@/server/audit";
import { createSession, createUser, hashPassword, sessionCookie } from "@/server/auth";
import { json, route } from "@/server/http";

export const POST = route({ auth: false, body: signupSchema, limit: { name: "signup", max: 10, seconds: 3600 } }, async ({ req, body }) => {
  const passwordHash = await hashPassword(body.password);
  const user = await db.transaction(async (tx) => {
    const { user } = await createUser(tx, { email: body.email, name: body.name, passwordHash });
    await audit(user.id, "account.created", { tx });
    return user;
  });
  const token = await createSession(user, req.headers.get("user-agent"));
  return json({ user: { name: user.name } }, 201, { "Set-Cookie": sessionCookie(req, token) });
});
