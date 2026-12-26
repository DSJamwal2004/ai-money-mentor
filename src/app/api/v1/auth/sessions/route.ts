import { audit } from "@/server/audit";
import { endOtherSessions } from "@/server/auth";
import { route } from "@/server/http";

/** Signs out everywhere except here. */
export const DELETE = route({}, async ({ session, userId }) => {
  await endOtherSessions(userId, session.id);
  await audit(userId, "sessions.ended");
});
