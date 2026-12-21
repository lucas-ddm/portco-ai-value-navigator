import { connection } from "next/server";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { meur, multiple, pct } from "@/lib/format";
import { getFundOverview } from "@/lib/portfolio";

export default async function ParticipationsPage() {
  await connection();
  const { portcos } = getFundOverview();
  return (
    <>
      <PageHeader en="Portfolio companies: pick one to see its value bridge and initiatives." kicker="Portefeuille" title="Participations" subtitle="Choisissez une participation pour voir son pont de valeur et ses initiatives." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {portcos.map((p) => (
          <Link key={p.id} href={`/participations/${p.id}`} className="group">
            <Card className="h-full transition-colors group-hover:border-primary/50">
              <CardHeader>
                <CardTitle>{p.name}</CardTitle>
                <CardDescription>
                  {p.sector}
                  {p.status === "realized" ? " · cédée" : ""}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-3 gap-2 text-sm tabular">
                <div>
                  <div className="text-xs text-muted-foreground">Valeur + distrib.</div>
                  <div className="font-medium">{meur(p.totalValue)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">MOIC</div>
                  <div className={`font-medium ${p.moic < 1 ? "text-critical" : ""}`}>{multiple(p.moic)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">TRI</div>
                  <div className="font-medium">{pct(p.irr)}</div>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
