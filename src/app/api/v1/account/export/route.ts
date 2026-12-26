import { today } from "@/lib/dates";
import { audit } from "@/server/audit";
import { exportAll } from "@/server/export";
import { route } from "@/server/http";

export const GET = route({ limit: { name: "export", max: 20, seconds: 3600 } }, async ({ userId }) => {
  const data = await exportAll(userId);
  await audit(userId, "account.exported");
  return new Response(JSON.stringify(data, null, 2), { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="ai-money-mentor-${today()}.json"`, "Cache-Control": "no-store" } });
});
