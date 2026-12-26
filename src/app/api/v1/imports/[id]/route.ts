import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { imports } from "@/db/schema";
import { audit } from "@/server/audit";
import { notFound, route } from "@/server/http";

/** Undoes an import: its entries are removed with it. */
export const DELETE = route({}, async ({ params, userId }) => {
  const [row] = await db.delete(imports).where(and(eq(imports.id, params.id), eq(imports.userId, userId))).returning({ id: imports.id, imported: imports.imported });
  if (!row) throw notFound("That import");
  await audit(userId, "import.undone", { entityId: row.id });
  return row;
});
