import { z } from "zod";
import { today } from "@/lib/dates";
import { parseQuickEntry } from "@/lib/quick-add";
import { ApiError, route } from "@/server/http";
import { suggestCategories } from "@/server/transactions";

/** Reads "450 swiggy yesterday" into a draft. Nothing is saved until the user confirms. */
export const POST = route({ body: z.object({ text: z.string().trim().min(1).max(200) }) }, async ({ body, userId }) => {
  const entry = parseQuickEntry(body.text, today());
  if (!entry) throw new ApiError(422, "no_amount", "Include an amount, for example “450 swiggy yesterday”.");
  const [category] = await suggestCategories(userId, [entry]);
  return { ...entry, categoryId: category.id, category: category.name };
});
