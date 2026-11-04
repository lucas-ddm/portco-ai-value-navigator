import { connection } from "next/server";
import { notFound } from "next/navigation";
import { BridgeChart, FinancialChart } from "@/components/charts/charts";
import { InitiativesTable } from "@/components/initiatives-table";
import { PageHeader } from "@/components/page-header";
import { Stat } from "@/components/stat";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { date, meur, multiple, pct } from "@/lib/format";
import { bridgeSteps } from "@/lib/metrics";
import { getPortcoDetail, listPortcoIds } from "@/lib/portfolio";

export function generateStaticParams() {
  return listPortcoIds().map((id) => ({ id }));
}

export default async function PortcoPage({ params }: PageProps<"/participations/[id]">) {
  await connection();
  const { id } = await params;
  const d = getPortcoDetail(id);
  if (!d) notFound();
  const { portco, deal, valuation, performance: p, bridge: b } = d;
  const realized = portco.status === "realized";
  const basisLabel = b.basis === "revenue" ? "CA" : "EBITDA";

  return (
    <>
      <PageHeader
        title={portco.name}
        subtitle={`${portco.sector} · ${portco.hq_city} · CEO ${portco.ceo} · DAF ${portco.cfo} · associé ${portco.deal_partner}`}
      >
        <div className="flex gap-2">
          {realized ? <Badge variant="muted">Cédée le {date(valuation.as_of_date)}</Badge> : null}
          <Badge variant="outline">Valorisée en EV / {basisLabel}</Badge>
        </div>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Stat label="Investi (part fonds)" value={meur(p.invested)} hint={`Entrée le ${date(deal.entry_date)}`} />
        <Stat label={realized ? "Valeur résiduelle" : "Valeur (part fonds)"} value={meur(p.value)} hint={`Détention ${pct(deal.fund_ownership, 0)}`} />
        <Stat label="Distribué" value={meur(p.distributed)} />
        <Stat label="MOIC brut" value={multiple(p.moic)} />
        <Stat label="TRI brut" value={pct(p.irr)} />
        <Stat
          label={`Multiple EV / ${basisLabel}`}
          value={multiple(valuation.multiple)}
          hint={`Entrée ${multiple(deal.entry_multiple)}`}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[repeat(2,minmax(0,1fr))]">
        <Card>
          <CardHeader>
            <CardTitle>Pont de valeur (equity à 100 %, M€)</CardTitle>
            <CardDescription>
              Organique + add-ons + multiple + dette = variation d&apos;equity.{" "}
              {d.bridgeBalanced ? (
                <span className="text-good-text">Contrôle de cohérence OK (écart inférieur à 1 k€).</span>
              ) : (
                <span className="text-critical">Pont incohérent : écart {meur(b.gap)}.</span>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <BridgeChart steps={bridgeSteps(b)} nowLabel={realized ? "Equity à la sortie" : undefined} />
            <Table className="tabular mt-2">
              <TableBody>
                <BridgeRow label={`Croissance organique (${basisLabel} hors add-ons × multiple d'entrée)`} v={b.organic} />
                <BridgeRow label={`Add-ons (${basisLabel} acquis × multiple d'entrée)`} v={b.addOns} />
                <BridgeRow label={`Effet multiple (${multiple(deal.entry_multiple)} → ${multiple(valuation.multiple)})`} v={b.multiple} />
                <BridgeRow label="Désendettement net" v={b.debt} />
                <TableRow className="font-medium">
                  <TableCell>Variation d&apos;equity à 100 %</TableCell>
                  <TableCell className="text-right">{meur(b.created, { sign: true })}</TableCell>
                </TableRow>
                <BridgeRow label="Distributions à 100 % (hors produit de cession)" v={b.distributions100} muted />
                <BridgeRow label="Equity réinjectée pour les add-ons (à 100 %)" v={b.reinjected100} muted />
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>EBITDA mensuel : réel, budget, business plan (M€)</CardTitle>
              <CardDescription>
                Cumul {d.asOf.slice(0, 4)} à fin {date(d.asOf).slice(3)} : réel {meur(d.ytdEbitda.actual)} vs budget{" "}
                {meur(d.ytdEbitda.budget)} ({pct(d.ytdEbitda.variancePct)})
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FinancialChart series={d.ebitdaSeries} metricLabel="EBITDA" />
            </CardContent>
          </Card>
          {d.addOns.length ? (
            <Card>
              <CardHeader>
                <CardTitle>Add-ons</CardTitle>
              </CardHeader>
              <CardContent className="px-2">
                <Table className="tabular">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Société</TableHead>
                      <TableHead>Closing</TableHead>
                      <TableHead className="text-right">CA LTM</TableHead>
                      <TableHead className="text-right">EBITDA LTM</TableHead>
                      <TableHead className="text-right">Prix (VE)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.addOns.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell>{a.name}</TableCell>
                        <TableCell>{date(a.close_date)}</TableCell>
                        <TableCell className="text-right">{meur(a.ltm_revenue)}</TableCell>
                        <TableCell className="text-right">{meur(a.ltm_ebitda)}</TableCell>
                        <TableCell className="text-right">{meur(a.price_ev)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Plan de création de valeur</CardTitle>
          <CardDescription>Seul le stade L5 validé par le DAF ({portco.cfo}) compte comme EBITDA prouvé.</CardDescription>
        </CardHeader>
        <CardContent className="px-2">
          {d.initiatives.length ? (
            <InitiativesTable rows={d.initiatives} showPortco={false} />
          ) : (
            <p className="px-3 text-sm text-muted-foreground">Aucune initiative enregistrée.</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function BridgeRow({ label, v, muted }: { label: string; v: number; muted?: boolean }) {
  return (
    <TableRow className={muted ? "text-muted-foreground" : undefined}>
      <TableCell className="whitespace-normal">{label}</TableCell>
      <TableCell className={`text-right ${!muted && v < 0 ? "text-critical" : ""}`}>{meur(v, { sign: !muted })}</TableCell>
    </TableRow>
  );
}
