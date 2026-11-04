import { connection } from "next/server";
import { loadDataset } from "@/lib/db";
import { reportingTemplate } from "@/lib/reporting";

export async function GET(_req: Request, ctx: RouteContext<"/api/modele/[id]">) {
  await connection();
  const { id } = await ctx.params;
  const data = loadDataset();
  if (!data.portcos.some((p) => p.id === id)) return new Response("Participation inconnue", { status: 404 });
  return new Response(reportingTemplate(data.financials.filter((f) => f.portco_id === id)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="modele-reporting-${id}.csv"`,
    },
  });
}
