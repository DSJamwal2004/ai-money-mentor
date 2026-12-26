import { endSession, sessionCookie } from "@/server/auth";
import { json, route } from "@/server/http";

export const POST = route({}, async ({ req, session }) => {
  await endSession(session.id);
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(req, null) });
});
