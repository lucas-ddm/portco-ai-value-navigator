import { connection } from "next/server";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { ProofBar } from "@/components/proof-bar";
import { Section } from "@/components/section";
import { KpiStrip, Stat } from "@/components/stat";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StageSteps } from "@/components/stage-steps";
import { MEASUREMENT_LABEL, date, hours, meur, multiple, pct } from "@/lib/format";
import { getAiOverview } from "@/lib/portfolio";

export default async function AiPage() {
  await connection();
  const { totals: t, split, initiatives } = getAiOverview();
  const proven = initiatives.filter((r) => r.proven > 0);
  const pipeline = initiatives
    .filter((r) => r.proven === 0)
    .sort((a, b) => (b.initiative.ebitda_forecast_keur ?? 0) - (a.initiative.ebitda_forecast_keur ?? 0));
  const activity = initiatives.filter((r) => r.alerts.includes("hours_without_pnl"));
  const validators = [...new Set(proven.map((r) => r.portcoName))];

  return (
    <>
      <PageHeader en="AI impact proof: of the EBITDA that AI initiatives promise, how much has been measured and signed off by each company's CFO."
        kicker="Création de valeur"
        title="Preuve de l'impact IA"
        subtitle={`${t.count} initiatives IA dans ${t.portcoCount} participations · montants en M€ d'EBITDA annuel`}
        message={
          <>
            Sur un objectif de <strong>{meur(split.target)}</strong> d&apos;EBITDA, <strong>{meur(split.proven)}</strong> est
            prouvé ({pct(split.provenShare, 0)}), validé par les DAF de {validators.join(" et ")}.{" "}
            <strong>{meur(split.forecastNotProven)}</strong> restent à prouver et {meur(split.notCovered)} de l&apos;objectif
            n&apos;ont pas encore de prévision en face.
          </>
        }
      />

      <KpiStrip>
        <Stat tone="proven" label="EBITDA prouvé" value={meur(t.provenEbitda)} hint="Validé par le DAF de la participation" />
        <Stat label="Reste à prouver" value={meur(split.forecastNotProven)} hint="Prévisions non validées" />
        <Stat
          label="Dépense IA récurrente"
          value={`${meur(t.recurringCost)} / an`}
          hint={`Couverte ${multiple(t.provenToRecurringCost)} par l'EBITDA prouvé`}
        />
        <Stat tone="activity" label="Heures déclarées" value={hours(t.hoursWithoutPnl)} hint="Activité, sans impact P&L" />
      </KpiStrip>

      <div className="mt-6 space-y-6">
        <Section
          number="1"
          title="De l'objectif à la preuve"
          unit="M€ d'EBITDA"
          footnote="« Prouvé » : impact mesuré puis validé par le DAF de la participation, avec une trace complète dans le journal d'audit. « Prévision » : estimation des équipes, non auditée (y compris pour les initiatives déjà validées)."
        >
          <ProofBar split={split} />
        </Section>

        <Section number="2" title="Impact prouvé" unit="M€" flush>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Initiative</TableHead>
                <TableHead>Participation</TableHead>
                <TableHead>Validé par</TableHead>
                <TableHead className="text-right">Coût récurrent / an</TableHead>
                <TableHead className="pr-5 text-right">EBITDA prouvé</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {proven.map((r) => (
                <TableRow key={r.initiative.id}>
                  <TableCell className="pl-5">
                    <InitiativeLink id={r.initiative.id} name={r.initiative.name} />
                  </TableCell>
                  <TableCell>{r.portcoName}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {r.initiative.validated_by}, DAF · {date(r.initiative.validated_at)}
                  </TableCell>
                  <TableCell className="text-right">{meur(r.recurringCost)}</TableCell>
                  <TableCell className="pr-5 text-right font-semibold">{meur(r.proven)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell className="pl-5" colSpan={3}>
                  Total prouvé
                </TableCell>
                <TableCell className="text-right">{meur(t.provenRecurringCost)}</TableCell>
                <TableCell className="pr-5 text-right">{meur(t.provenEbitda)}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </Section>

        <Section
          number="3"
          title="Initiatives à transformer en EBITDA"
          description="Classées par EBITDA attendu. La dernière colonne indique ce qui manque pour atteindre la preuve."
          unit="M€"
          flush
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Initiative</TableHead>
                <TableHead>Participation</TableHead>
                <TableHead>Avancement</TableHead>
                <TableHead>Mesure</TableHead>
                <TableHead className="text-right">Prévision</TableHead>
                <TableHead className="pr-5">Prochaine étape</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pipeline.map((r) => (
                <TableRow key={r.initiative.id}>
                  <TableCell className="whitespace-normal pl-5">
                    <InitiativeLink id={r.initiative.id} name={r.initiative.name} />
                  </TableCell>
                  <TableCell>{r.portcoName}</TableCell>
                  <TableCell>
                    <StageSteps stage={r.initiative.stage} />
                  </TableCell>
                  <TableCell className="text-muted-foreground">{r.ai ? MEASUREMENT_LABEL[r.ai.measurement_status] : "–"}</TableCell>
                  <TableCell className="text-right font-medium">{meur(r.initiative.ebitda_forecast_keur)}</TableCell>
                  <TableCell className="whitespace-normal pr-5">{r.nextStep}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>

        <Section
          number="4"
          title="Activité déclarée sans impact P&L"
          unit="heures / an"
          footnote="Les heures « gagnées » mesurent l'usage de l'outil. Elles ne deviennent de l'EBITDA que si une décision les convertit (poste non remplacé, sous-traitance arrêtée, recrutement gelé). Elles ne sont jamais converties en euros ici."
          flush
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Initiative</TableHead>
                <TableHead>Participation</TableHead>
                <TableHead>Décision de conversion</TableHead>
                <TableHead className="pr-5 text-right">Heures déclarées</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activity.map((r) => (
                <TableRow key={r.initiative.id}>
                  <TableCell className="pl-5">
                    <InitiativeLink id={r.initiative.id} name={r.initiative.name} />
                  </TableCell>
                  <TableCell>{r.portcoName}</TableCell>
                  <TableCell className="whitespace-normal text-muted-foreground">
                    {r.initiative.decision_signed ? r.initiative.managerial_decision : "Aucune décision signée"}
                  </TableCell>
                  <TableCell className="pr-5 text-right">{hours(r.ai?.hours_saved_yr ?? 0)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell className="pl-5" colSpan={3}>
                  Total
                </TableCell>
                <TableCell className="pr-5 text-right">{hours(t.hoursWithoutPnl)}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </Section>
      </div>
    </>
  );
}

function InitiativeLink({ id, name }: { id: string; name: string }) {
  return (
    <Link href={`/initiatives/${id}`} className="font-medium text-accent hover:underline">
      {name}
      <span className="ml-1.5 text-xs font-normal text-subtle">{id}</span>
    </Link>
  );
}
