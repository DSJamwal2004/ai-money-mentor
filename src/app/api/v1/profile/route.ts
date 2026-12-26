import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles, users } from "@/db/schema";
import { toPaise } from "@/lib/money";
import { profileSchema } from "@/lib/schemas";
import { audit } from "@/server/audit";
import { route } from "@/server/http";

export const PATCH = route({ body: profileSchema }, async ({ body, userId }) => {
  const { name, aiConsent, liquidSavings, investments, termCover, healthCover, ...plain } = body;
  const money = (v: number | null | undefined) => (v === undefined ? undefined : v === null ? null : toPaise(v));
  await db.transaction(async (tx) => {
    if (name) await tx.update(users).set({ name }).where(eq(users.id, userId));
    await tx.update(profiles).set({
      ...plain, liquidSavingsPaise: money(liquidSavings), investmentsPaise: money(investments), termCoverPaise: money(termCover), healthCoverPaise: money(healthCover),
      ...(aiConsent !== undefined && { aiConsentAt: aiConsent ? new Date() : null }), updatedAt: new Date(),
    }).where(eq(profiles.userId, userId));
    if (aiConsent !== undefined) await audit(userId, aiConsent ? "ai_consent.given" : "ai_consent.withdrawn", { tx });
  });
});
