import { z } from "zod";
import { MAX_CSV_BYTES, readStatement } from "@/lib/csv";
import { today } from "@/lib/dates";
import { ApiError, route } from "@/server/http";
import { markDuplicates, suggestCategories } from "@/server/transactions";

/** Parses a statement and proposes categories. The file is processed in memory and never stored. */
export const POST = route({ body: z.object({ text: z.string().min(1, "The file is empty") }), maxBytes: MAX_CSV_BYTES * 1.2, limit: { name: "import", max: 30, seconds: 3600 } }, async ({ body, userId }) => {
  const parsed = readStatement(body.text, today());
  if ("error" in parsed) throw new ApiError(422, "unreadable", parsed.error);
  if (!parsed.rows.length) throw new ApiError(422, "unreadable", "The table was found, but none of its rows could be read.");
  const cats = await suggestCategories(userId, parsed.rows);
  const rows = await markDuplicates(userId, parsed.rows.map((r, i) => ({ ...r, categoryId: cats[i].id })));
  return { rows, errors: parsed.errors.slice(0, 50), errorCount: parsed.errors.length, dateFormat: parsed.dateFormat };
});
