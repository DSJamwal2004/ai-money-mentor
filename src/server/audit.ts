import { db, type Tx } from "@/db";
import { auditLog } from "@/db/schema";

/** `detail` must never contain amounts, descriptions or other financial content. */
export const audit = (userId: string, action: string, o: { entityId?: string; detail?: string; tx?: Tx } = {}) =>
  (o.tx ?? db).insert(auditLog).values({ userId, action, entityId: o.entityId, detail: o.detail });
