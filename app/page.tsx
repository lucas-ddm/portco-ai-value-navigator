import { connection } from "next/server";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ProofBar } from "@/components/proof-bar";
import { Section } from "@/components/section";
import { KpiStrip, Stat } from "@/components/stat";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { date, meur, multiple, pct } from "@/lib/format";
import { scaleMax, share } from "@/lib/metrics";
import { getAiOverview, getFundOverview } from "@/lib/portfolio";

export default async function FundPage() {
  await connection();
  const { fund, totals: t, portcos } = getFundOverview();
  const { split } = getAiOverview();
  const below = portcos.filter((p) => p.moic < 1);
  const realized = portcos.filter((p) => p.status === "realized");
  const max = scaleMax(portcos.map((p) => p.moic));

  return (
    <>
      <PageHeader en="Fund overview: returns by portfolio company, and how much of the EBITDA promised by AI has actually been validated."
        kicker="Portefeuille"
        title={fund.name.replace(" (fictif)", "")}
        subtitle={`Millésime ${fund.vintage} · taille ${meur(fund.size_keur)} · ${portcos.length} participations dont ${realized.length} cédée · valorisation au ${date(fund.as_of_date)}`}
        message={
          <>
            Le fonds affiche un MOIC brut de <strong>{multiple(t.moic)}</strong> et un TRI brut de <strong>{pct(t.irr)}</strong>{" "}
            sur {meur(t.invested)} investis, dont {meur(t.distributed)} déjà distribués (DPI {multiple(t.dpi)}).
            {below.length ? (
              <>
                {" "}
                {below.map((p) => p.name).join(", ")} {below.length > 1 ? "sont" : "est"} sous 1,0x.
              </>
            ) : null}{" "}
            L&apos;IA a produit <strong>{meur(split.proven)}</strong> d&apos;EBITDA prouvé à ce jour.
          </>
        }
      />

      <KpiStrip>
        <Stat label="Investi" value={meur(t.invested)} />
        <Stat label="Valeur résiduelle" value={meur(t.value)} />
        <Stat label="Distribué" value={meur(t.distributed)} />
        <Stat label="MOIC brut" value={multiple(t.moic)} />
        <Stat label="TRI brut" value={pct(t.irr)} />
        <Stat label="DPI" value={multiple(t.dpi)} hint={`RVPI ${multiple(t.rvpi)}`} />
      </KpiStrip>

      <div className="mt-6 space-y-6">
        <Section
          number="1"
          title="Performance par participation"
          unit="M€, part du fonds"
          flush
          footnote="MOIC brut = (valeur résiduelle + distributions) / montants investis, réinvestissements inclus. TRI brut calculé sur les flux du fonds et la valeur résiduelle à la date de valorisation. Avant frais et carried interest."
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Participation</TableHead>
                <TableHead>Entrée</TableHead>
                <TableHead className="text-right">Détention</TableHead>
                <TableHead className="text-right">Investi</TableHead>
                <TableHead className="text-right">Valeur</TableHead>
                <TableHead className="text-right">Distribué</TableHead>
                <TableHead className="w-[200px]">MOIC brut</TableHead>
                <TableHead className="pr-5 text-right">TRI brut</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {portcos.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="pl-5">
                    <Link href={`/participations/${p.id}`} className="font-medium text-accent hover:underline">
                      {p.name}
                    </Link>
                    <div className="text-xs text-subtle">
                      {p.sector}
                      {p.status === "realized" ? " · cédée" : ""}
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{date(p.entryDate)}</TableCell>
                  <TableCell className="text-right">{pct(p.ownership, 0)}</TableCell>
                  <TableCell className="text-right">{meur(p.invested)}</TableCell>
                  <TableCell className="text-right">{meur(p.value)}</TableCell>
                  <TableCell className="text-right">{meur(p.distributed)}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div className="relative h-2 flex-1 rounded-full bg-surface-2">
                        <div
                          className={p.moic < 1 ? "h-2 rounded-full bg-critical" : "h-2 rounded-full bg-accent"}
                          style={{ width: `${share(p.moic, max) * 100}%` }}
                        />
                        <div className="absolute inset-y-[-3px] w-px bg-foreground/60" style={{ left: `${share(1, max) * 100}%` }} title="1,0x" />
                      </div>
                      <span className={`w-12 text-right font-semibold ${p.moic < 1 ? "text-critical" : ""}`}>{multiple(p.moic)}</span>
                    </div>
                  </TableCell>
                  <TableCell className={`pr-5 text-right ${p.irr < 0 ? "text-critical" : ""}`}>{pct(p.irr)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell className="pl-5" colSpan={3}>
                  Total fonds
                </TableCell>
                <TableCell className="text-right">{meur(t.invested)}</TableCell>
                <TableCell className="text-right">{meur(t.value)}</TableCell>
                <TableCell className="text-right">{meur(t.distributed)}</TableCell>
                <TableCell>
                  <span className="block text-right">{multiple(t.moic)}</span>
                </TableCell>
                <TableCell className="pr-5 text-right">{pct(t.irr)}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </Section>

        <Section
          number="2"
          title="Impact de l'IA sur l'EBITDA du portefeuille"
          unit="M€ d'EBITDA"
          actions={
            <Link href="/ia" className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
              Détail <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          }
        >
          <ProofBar split={split} />
        </Section>
      </div>
    </>
  );
}
