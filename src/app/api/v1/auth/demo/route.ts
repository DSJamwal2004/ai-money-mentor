import { today } from "@/lib/dates";
import { createSession, removeExpired, sessionCookie } from "@/server/auth";
import { createDemo } from "@/server/demo";
import { json, route } from "@/server/http";

export const maxDuration = 30;
export const POST = route({ auth: false, limit: { name: "demo", max: 10, seconds: 3600 } }, async ({ req }) => {
  await removeExpired();
  const user = await createDemo(today());
  const token = await createSession(user, req.headers.get("user-agent"));
  return json({ user: { name: user.name } }, 201, { "Set-Cookie": sessionCookie(req, token, 86_400) });
});
