import { importSchema } from "@/lib/schemas";
import { audit } from "@/server/audit";
import { json, route } from "@/server/http";
import { importTransactions } from "@/server/transactions";

export const maxDuration = 30;
export const POST = route({ body: importSchema, maxBytes: 3_000_000, limit: { name: "import", max: 30, seconds: 3600 } }, async ({ body, userId }) => {
  const batch = await importTransactions(userId, body.filename, body.rows, body.skipped);
  await audit(userId, "import.created", { entityId: batch.id, detail: `${batch.imported} rows` });
  return json({ id: batch.id, imported: batch.imported }, 201);
});
