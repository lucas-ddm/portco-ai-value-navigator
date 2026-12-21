import { connection } from "next/server";
import { NewInitiative } from "@/components/forms/new-initiative";
import { PageHeader } from "@/components/page-header";
import { Section } from "@/components/section";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { STAGE_LABEL, meur } from "@/lib/format";
import { STAGE_REQUIREMENT, funnelTotals } from "@/lib/metrics";
import { getAiOverview, getFundOverview, listInitiatives } from "@/lib/portfolio";
import { RegistryFilter } from "./registry-filter";

export default async function RegistryPage() {
  await connection();
  const rows = listInitiatives();
  const { portcos } = getFundOverview();
  const { funnelAll } = getAiOverview();
  const tot = funnelTotals(funnelAll);
  const atRisk = rows.filter((r) => r.initiative.status === "at_risk" || r.initiative.status === "off_track");

  return (
    <>
      <PageHeader en="Value creation plan: every initiative, where it stands on the six-step proof ladder, and what it still needs."
        kicker="Création de valeur"
        title="Plan de création de valeur"
        subtitle="Registre de toutes les initiatives des participations, IA et hors IA · montants en M€ d'EBITDA annuel"
        message={
          <>
            {tot.count} initiatives pour un objectif de <strong>{meur(tot.target)}</strong> d&apos;EBITDA :{" "}
            <strong>{meur(tot.proven)}</strong> sont prouvés (validés par les DAF), {meur(tot.forecast)} sont en prévision.{" "}
            {atRisk.length} initiatives sont à risque ou en retard.
          </>
        }
      >
        <NewInitiative portcos={portcos.filter((p) => p.status === "active").map((p) => ({ id: p.id, name: p.name }))} />
      </PageHeader>

      <div className="space-y-6">
        <Section
          number="1"
          title="Les six étapes de la preuve"
          unit="M€"
          flush
          footnote="Une initiative franchit les six étapes dans l'ordre, chacune quand sa condition est remplie. Seule la dernière (impact validé par le DAF de la participation, trace complète dans le journal d'audit) compte comme EBITDA prouvé."
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Étape</TableHead>
                <TableHead>Condition pour l&apos;atteindre</TableHead>
                <TableHead className="text-right">Initiatives</TableHead>
                <TableHead className="text-right">Cible</TableHead>
                <TableHead className="text-right">Prévision</TableHead>
                <TableHead className="pr-5 text-right">Prouvé</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {funnelAll.map((b) => (
                <TableRow key={b.stage}>
                  <TableCell className={`pl-5 font-medium ${b.stage === "L5" ? "text-good-text" : ""}`}>
                    <span className="mr-2 text-subtle">{Number(b.stage.slice(1)) + 1}.</span>
                    {STAGE_LABEL[b.stage]}
                  </TableCell>
                  <TableCell className="whitespace-normal text-muted-foreground">{STAGE_REQUIREMENT[b.stage]}</TableCell>
                  <TableCell className="text-right">{b.count}</TableCell>
                  <TableCell className="text-right">{meur(b.target)}</TableCell>
                  <TableCell className="text-right text-muted-foreground">{meur(b.forecast)}</TableCell>
                  <TableCell className="pr-5 text-right font-semibold">{b.proven ? meur(b.proven) : "–"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>

        <Section number="2" title="Registre des initiatives" unit="M€" flush>
          <RegistryFilter rows={rows} portcos={portcos.map((p) => ({ id: p.id, name: p.name }))} />
        </Section>
      </div>
    </>
  );
}
