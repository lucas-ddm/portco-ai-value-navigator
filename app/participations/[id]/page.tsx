import { connection } from "next/server";
import { notFound } from "next/navigation";
import { BridgeChart, FinancialChart } from "@/components/charts/charts";
import { InitiativesTable } from "@/components/initiatives-table";
import { PageHeader } from "@/components/page-header";
import { Section } from "@/components/section";
import { KpiStrip, Stat } from "@/components/stat";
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

  const sign = (v: number) => meur(v, { sign: true });
  const ytd = d.ytdEbitda;

  return (
    <>
      <PageHeader en="Portfolio company: value bridge from entry to today, monthly EBITDA versus budget, and its value creation plan."
        kicker={realized ? `Participation cédée le ${date(valuation.as_of_date)}` : "Participation"}
        title={portco.name}
        subtitle={`${portco.sector} · ${portco.hq_city} · CEO ${portco.ceo} · DAF ${portco.cfo} · associé(e) ${portco.deal_partner} · valorisée en VE / ${basisLabel}`}
        message={
          <>
            Depuis l&apos;entrée le {date(deal.entry_date)}, l&apos;equity à 100 % est passée de {meur(b.equityEntry)} à{" "}
            <strong>{meur(b.equityNow)}</strong> ({sign(b.created)}) : croissance organique {sign(b.organic)}, add-ons{" "}
            {sign(b.addOns)}, multiple {sign(b.multiple)}, désendettement {sign(b.debt)}. Pour le fonds : MOIC brut{" "}
            <strong>{multiple(p.moic)}</strong>, TRI brut <strong>{pct(p.irr)}</strong>.
            {!realized && ytd.budget ? (
              <>
                {" "}
                EBITDA {d.asOf.slice(0, 4)} à fin {date(d.asOf).slice(3)} : {meur(ytd.actual)}, soit {pct(ytd.variancePct)} par rapport au
                budget.
              </>
            ) : null}
          </>
        }
      />

      <KpiStrip>
        <Stat label="Investi" value={meur(p.invested)} hint={`Détention ${pct(deal.fund_ownership, 0)}`} />
        <Stat label={realized ? "Valeur résiduelle" : "Valeur"} value={meur(p.value)} hint="Part du fonds" />
        <Stat label="Distribué" value={meur(p.distributed)} />
        <Stat label="MOIC brut" value={multiple(p.moic)} />
        <Stat label="TRI brut" value={pct(p.irr)} />
        <Stat label={`Multiple VE / ${basisLabel}`} value={multiple(valuation.multiple)} hint={`Entrée ${multiple(deal.entry_multiple)}`} />
      </KpiStrip>

      <div className="mt-6 space-y-6">
        <Section
          number="1"
          title="Pont de valeur"
          unit="M€, equity à 100 %"
          footnote={
            <>
              Organique = ({basisLabel} actuel − {basisLabel} d&apos;entrée − {basisLabel} des add-ons) × multiple d&apos;entrée ; add-ons ={" "}
              {basisLabel} acquis × multiple d&apos;entrée ; multiple = variation de multiple × {basisLabel} actuel ; dette = baisse de la
              dette nette.{" "}
              {d.bridgeBalanced ? "Contrôle : la somme des effets égale la variation d'equity (écart inférieur à 1 k€)." : (
                <span className="text-critical">Contrôle en échec : écart de {meur(b.gap)}.</span>
              )}
            </>
          }
        >
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <BridgeChart steps={bridgeSteps(b)} nowLabel={realized ? "Sortie" : undefined} />
            <Table>
              <TableBody>
                <BridgeRow label="Equity à l'entrée" v={b.equityEntry} total />
                <BridgeRow label="Croissance organique" v={b.organic} />
                <BridgeRow label="Add-ons" v={b.addOns} />
                <BridgeRow label={`Effet multiple (${multiple(deal.entry_multiple)} → ${multiple(valuation.multiple)})`} v={b.multiple} />
                <BridgeRow label="Désendettement" v={b.debt} />
                <BridgeRow label={realized ? "Equity à la sortie" : "Equity actuelle"} v={b.equityNow} total />
                <BridgeRow label="Distributions (hors produit de cession)" v={b.distributions100} muted />
                <BridgeRow label="Equity réinjectée pour les add-ons" v={b.reinjected100} muted />
              </TableBody>
            </Table>
          </div>
        </Section>

        <Section
          number="2"
          title="EBITDA mensuel : réel, budget et business plan"
          unit="M€"
          footnote="Source : reportings mensuels de la participation. Le budget n'est disponible que pour l'exercice en cours."
        >
          <FinancialChart series={d.ebitdaSeries} metricLabel="EBITDA" />
        </Section>

        <Section
          number="3"
          title="Plan de création de valeur"
          unit="M€ d'EBITDA"
          description={`Seul un impact validé par ${portco.cfo}, DAF de la participation, compte comme EBITDA prouvé.`}
          flush
        >
          {d.initiatives.length ? (
            <InitiativesTable rows={d.initiatives} showPortco={false} />
          ) : (
            <p className="px-5 py-4 text-sm text-muted-foreground">Aucune initiative enregistrée.</p>
          )}
        </Section>

        {d.addOns.length ? (
          <Section number="4" title="Add-ons" unit="M€" flush>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Société</TableHead>
                  <TableHead>Closing</TableHead>
                  <TableHead className="text-right">CA LTM</TableHead>
                  <TableHead className="text-right">EBITDA LTM</TableHead>
                  <TableHead className="text-right">Prix (VE)</TableHead>
                  <TableHead className="pr-5 text-right">Equity réinjectée (100 %)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.addOns.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="pl-5 font-medium">{a.name}</TableCell>
                    <TableCell>{date(a.close_date)}</TableCell>
                    <TableCell className="text-right">{meur(a.ltm_revenue)}</TableCell>
                    <TableCell className="text-right">{meur(a.ltm_ebitda)}</TableCell>
                    <TableCell className="text-right">{meur(a.price_ev)}</TableCell>
                    <TableCell className="pr-5 text-right">{meur(a.equity_injected_100)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Section>
        ) : null}
      </div>
    </>
  );
}

function BridgeRow({ label, v, muted, total }: { label: string; v: number; muted?: boolean; total?: boolean }) {
  return (
    <TableRow className={muted ? "text-muted-foreground" : total ? "bg-surface-2/70 font-semibold" : undefined}>
      <TableCell className="whitespace-normal">{label}</TableCell>
      <TableCell className={`text-right ${!muted && !total && v < 0 ? "text-critical" : ""}`}>
        {meur(v, { sign: !muted && !total })}
      </TableCell>
    </TableRow>
  );
}
