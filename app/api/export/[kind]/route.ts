import { connection } from "next/server";
import { EXPORTS, type ExportKind } from "@/lib/exports";

export async function GET(_req: Request, ctx: RouteContext<"/api/export/[kind]">) {
  await connection();
  const { kind } = await ctx.params;
  const exp = EXPORTS[kind as ExportKind];
  if (!exp) return new Response("Export inconnu", { status: 404 });
  return new Response(exp.build(), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exp.filename}"`,
    },
  });
}
