import { connection } from "next/server";
import { Download } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { KpiStrip, Stat } from "@/components/stat";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EVIDENCE_LABEL, STAGE_LABEL, date, hours, meur, multiple, pct } from "@/lib/format";
import { getAiOverview, getAuditJournal, getFundOverview, listInitiatives } from "@/lib/portfolio";
import { PrintButton } from "./print-button";

export default async function SynthesePage() {
  await connection();
  const { fund, totals: t, portcos } = getFundOverview();
  const { totals: ai } = getAiOverview();
  const rows = listInitiatives();
  const proven = rows.filter((r) => r.proven > 0);
  const aiProven = proven.filter((r) => r.initiative.is_ai);
  const unsigned = rows.filter((r) => r.initiative.is_ai && !r.initiative.decision_signed);
  const journal = getAuditJournal();

  return (
    <div className="space-y-6 print:space-y-4 print:text-[12px]">
      <PageHeader en="Investment Committee summary, printable as PDF, with CSV exports."
        kicker="Gouvernance"
        title="Synthèse pour le comité"
        subtitle={`${fund.name} · valorisation au ${date(fund.as_of_date)} · montants en M€`}
      >
        <div className="flex flex-wrap gap-2 print:hidden">
          <PrintButton />
          {[
            ["participations", "Participations"],
            ["initiatives", "Registre"],
            ["journal", "Journal d'audit"],
          ].map(([k, label]) => (
            <a
              key={k}
              href={`/api/export/${k}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-xs font-medium hover:bg-surface-2"
            >
              <Download className="size-3.5" aria-hidden /> {label} (CSV)
            </a>
          ))}
        </div>
      </PageHeader>

      <section>
        <h2 className="mb-2 text-sm font-semibold">1. Performance du fonds</h2>
        <KpiStrip>
          <Stat label="Investi" value={meur(t.invested)} />
          <Stat label="Valeur résiduelle" value={meur(t.value)} />
          <Stat label="Distribué" value={meur(t.distributed)} />
          <Stat label="MOIC brut" value={multiple(t.moic)} />
          <Stat label="TRI brut" value={pct(t.irr)} />
          <Stat label="DPI" value={multiple(t.dpi)} />
        </KpiStrip>
        <Card className="mt-3">
          <CardContent className="px-2">
            <Table className="tabular">
              <TableHeader>
                <TableRow>
                  <TableHead>Participation</TableHead>
                  <TableHead className="text-right">Investi</TableHead>
                  <TableHead className="text-right">Valeur + distrib.</TableHead>
                  <TableHead className="text-right">MOIC</TableHead>
                  <TableHead className="text-right">TRI</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {portcos.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      {p.name}
                      {p.status === "realized" ? <span className="text-muted-foreground"> (cédée)</span> : null}
                    </TableCell>
                    <TableCell className="text-right">{meur(p.invested)}</TableCell>
                    <TableCell className="text-right">{meur(p.totalValue)}</TableCell>
                    <TableCell className={`text-right ${p.moic < 1 ? "text-critical" : ""}`}>{multiple(p.moic)}</TableCell>
                    <TableCell className="text-right">{pct(p.irr)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell>Fonds</TableCell>
                  <TableCell className="text-right">{meur(t.invested)}</TableCell>
                  <TableCell className="text-right">–</TableCell>
                  <TableCell className="text-right">{multiple(t.moic)}</TableCell>
                  <TableCell className="text-right">{pct(t.irr)}</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </CardContent>
        </Card>
      </section>

      <section className="print:break-before-page">
        <h2 className="mb-2 text-sm font-semibold">2. Preuve de l&apos;impact P&amp;L de l&apos;IA</h2>
        <KpiStrip>
          <Stat tone="proven" label="EBITDA IA prouvé (validé DAF)" value={meur(ai.provenEbitda)} />
          <Stat label="EBITDA IA en prévision (non prouvé)" value={meur(ai.forecastEbitda)} />
          <Stat label="Dépense IA récurrente" value={`${meur(ai.recurringCost)} / an`} />
          <Stat tone="activity" label="Heures déclarées sans conversion P&L" value={hours(ai.hoursWithoutPnl)} hint="Activité, pas un gain P&L" />
        </KpiStrip>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Initiatives IA prouvées</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              {aiProven.length ? (
                aiProven.map((r) => (
                  <div key={r.initiative.id} className="flex justify-between gap-2">
                    <span>
                      {r.initiative.id} {r.initiative.name} · {r.portcoName} · validé par {r.initiative.validated_by}
                    </span>
                    <span className="tabular shrink-0 font-medium text-good-text">{meur(r.proven)}</span>
                  </div>
                ))
              ) : (
                <p className="text-muted-foreground">Aucune.</p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Points d&apos;attention</CardTitle>
              <CardDescription>
                {ai.noBaseline} initiative(s) IA sans point de départ mesuré · {ai.unsignedDecision} décision(s) non signée(s)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              {unsigned.map((r) => (
                <div key={r.initiative.id}>
                  {r.initiative.id} {r.initiative.name} ({r.portcoName}) · {STAGE_LABEL[r.initiative.stage]} · décision non signée
                </div>
              ))}
              {journal.anomalies.map((a) => (
                <div key={a.initiative.id} className="text-critical">
                  {a.initiative.id} {a.initiative.name} · {a.evidence.issues.map((i) => EVIDENCE_LABEL[i]).join(", ")} ·{" "}
                  {meur(a.quarantined)} écartés de l&apos;EBITDA prouvé
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold">3. Plan de création de valeur : EBITDA prouvé (toutes initiatives)</h2>
        <Card>
          <CardContent className="px-2">
            <Table className="tabular">
              <TableHeader>
                <TableRow>
                  <TableHead>Initiative</TableHead>
                  <TableHead>Participation</TableHead>
                  <TableHead>Validé par</TableHead>
                  <TableHead className="text-right">Prouvé</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {proven.map((r) => (
                  <TableRow key={r.initiative.id}>
                    <TableCell className="whitespace-normal">
                      {r.initiative.id} {r.initiative.name}
                    </TableCell>
                    <TableCell>{r.portcoName}</TableCell>
                    <TableCell>
                      {r.initiative.validated_by} · {date(r.initiative.validated_at)}
                    </TableCell>
                    <TableCell className="text-right font-medium">{meur(r.proven)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <p className="mt-2 text-xs text-muted-foreground">
          Règles : seul un impact validé par le DAF de la participation, avec une trace complète dans le journal d&apos;audit, compte comme EBITDA
          prouvé. Les heures gagnées ne sont jamais converties en euros. Calculs déterministes (lib/metrics.ts).
        </p>
      </section>
    </div>
  );
}
