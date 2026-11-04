import { connection } from "next/server";
import Link from "next/link";
import { MoicChart } from "@/components/charts/charts";
import { PageHeader } from "@/components/page-header";
import { Stat } from "@/components/stat";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { date, meur, multiple, pct } from "@/lib/format";
import { getAiOverview, getFundOverview } from "@/lib/portfolio";

export default async function FundPage() {
  await connection();
  const { fund, totals, portcos } = getFundOverview();
  const ai = getAiOverview().totals;
  return (
    <>
      <PageHeader
        title="Vue fonds"
        subtitle={`${fund.name} · millésime ${fund.vintage} · taille ${meur(fund.size_keur)} · valorisation au ${date(fund.as_of_date)}`}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Stat label="Investi" value={meur(totals.invested)} />
        <Stat label="Valeur résiduelle" value={meur(totals.value)} />
        <Stat label="Distribué" value={meur(totals.distributed)} />
        <Stat label="MOIC brut" value={multiple(totals.moic)} />
        <Stat label="TRI brut" value={pct(totals.irr)} />
        <Stat label="DPI" value={multiple(totals.dpi)} hint={`RVPI ${multiple(totals.rvpi)}`} />
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <Stat
          tone="proven"
          label="EBITDA IA prouvé (L5, validé DAF)"
          value={meur(ai.provenEbitda)}
          hint={<Link className="underline underline-offset-2" href="/ia">Voir la preuve IA</Link>}
        />
        <Stat label="EBITDA IA en prévision (non prouvé)" value={meur(ai.forecastEbitda)} hint={`Cible ${meur(ai.targetEbitda)}`} />
        <Stat label="Dépense IA récurrente" value={`${meur(ai.recurringCost)} / an`} hint={`Build cumulé ${meur(ai.buildCost)}`} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Participations</CardTitle>
            <CardDescription>Montants en M€, part du fonds. Classées par date d&apos;entrée.</CardDescription>
          </CardHeader>
          <CardContent className="px-2">
            <Table className="tabular">
              <TableHeader>
                <TableRow>
                  <TableHead>Participation</TableHead>
                  <TableHead>Entrée</TableHead>
                  <TableHead className="text-right">Détention</TableHead>
                  <TableHead className="text-right">Investi</TableHead>
                  <TableHead className="text-right">Valeur</TableHead>
                  <TableHead className="text-right">Distribué</TableHead>
                  <TableHead className="text-right">MOIC</TableHead>
                  <TableHead className="text-right">TRI</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {portcos.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      <Link href={`/participations/${p.id}`} className="font-medium hover:underline">
                        {p.name}
                      </Link>
                      <div className="text-xs text-muted-foreground">
                        {p.sector}
                        {p.status === "realized" ? (
                          <Badge variant="muted" className="ml-2">
                            Cédée
                          </Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>{date(p.entryDate)}</TableCell>
                    <TableCell className="text-right">{pct(p.ownership, 0)}</TableCell>
                    <TableCell className="text-right">{meur(p.invested)}</TableCell>
                    <TableCell className="text-right">{meur(p.value)}</TableCell>
                    <TableCell className="text-right">{meur(p.distributed)}</TableCell>
                    <TableCell className={`text-right font-medium ${p.moic < 1 ? "text-critical" : ""}`}>{multiple(p.moic)}</TableCell>
                    <TableCell className={`text-right ${p.irr < 0 ? "text-critical" : ""}`}>{pct(p.irr)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell>Fonds</TableCell>
                  <TableCell />
                  <TableCell />
                  <TableCell className="text-right">{meur(totals.invested)}</TableCell>
                  <TableCell className="text-right">{meur(totals.value)}</TableCell>
                  <TableCell className="text-right">{meur(totals.distributed)}</TableCell>
                  <TableCell className="text-right">{multiple(totals.moic)}</TableCell>
                  <TableCell className="text-right">{pct(totals.irr)}</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>MOIC brut par participation</CardTitle>
            <CardDescription>(Valeur + distribué) / investi. Ligne pointillée : 1,0x.</CardDescription>
          </CardHeader>
          <CardContent>
            <MoicChart rows={[...portcos].sort((a, b) => b.moic - a.moic).map((p) => ({ name: p.name, moic: p.moic }))} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
