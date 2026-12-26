import { loginSchema } from "@/lib/schemas";
import { audit } from "@/server/audit";
import { checkPassword, createSession, findByEmail, removeExpired, sessionCookie } from "@/server/auth";
import { ApiError, json, route } from "@/server/http";
import { limit } from "@/server/rate-limit";

export const POST = route({ auth: false, body: loginSchema, limit: { name: "login-ip", max: 30, seconds: 900 } }, async ({ req, body }) => {
  // A second limit per account slows guessing that is spread over many addresses.
  const r = await limit(`login:${body.email.toLowerCase()}`, 8, 900);
  if (!r.ok) throw new ApiError(429, "slow_down", "Too many attempts for this account. Try again in 15 minutes.", undefined, { "Retry-After": String(r.retryAfter) });
  const user = await findByEmail(body.email);
  if (!(await checkPassword(user?.passwordHash, body.password)) || !user) throw new ApiError(401, "bad_credentials", "The email or password is not right.");
  const token = await createSession(user, req.headers.get("user-agent"));
  await audit(user.id, "session.created");
  await removeExpired();
  return json({ user: { name: user.name } }, 200, { "Set-Cookie": sessionCookie(req, token) });
});
