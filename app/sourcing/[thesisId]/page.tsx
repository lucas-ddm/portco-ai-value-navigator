import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deleteThesisAction } from "@/app/sourcing/actions";
import { PageHeader } from "@/components/page-header";
import { Section } from "@/components/section";
import { RefreshUniverse } from "@/components/sourcing/forms";
import { FlagBadge, PipelineBadge, ScoreCell } from "@/components/sourcing/labels";
import { KpiStrip, Stat } from "@/components/stat";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { date, int, meur, pct } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EFFECTIF_TRANCHES, REGIONS } from "@/lib/sourcing/referentiels";
import { OWNERSHIP_LABEL } from "@/lib/sourcing/scoring";
import { scoredUniverse } from "@/lib/sourcing/service";
import { getThesis } from "@/lib/sourcing/store";

const VIEWS = {
  tous: "Toutes",
  priorite: "Prioritaires (≥ 70)",
  succession: "Transmission (dirigeant ≥ 60 ans)",
  suivi: "En suivi",
} as const;
type View = keyof typeof VIEWS;

// Route dynamique alimentée par les registres : rendue à la demande.
export const instant = false;

export default async function ThesisPage({ params, searchParams }: PageProps<"/sourcing/[thesisId]">) {
  await connection();
  const { thesisId } = await params;
  const sp = await searchParams;
  const view: View = typeof sp.vue === "string" && sp.vue in VIEWS ? (sp.vue as View) : "tous";
  const thesis = getThesis(Number(thesisId));
  if (!thesis) notFound();
  const { rows, summary } = scoredUniverse(thesis);

  const shown = rows.filter((r) => {
    if (view === "priorite") return !r.scores.excluded && (r.scores.global ?? 0) >= 70;
    if (view === "succession") return (r.facts.seniorExecutive?.age ?? 0) >= 60 && r.facts.ownership !== "groupe" && !r.scores.excluded;
    if (view === "suivi") return r.pipeline !== null;
    return true;
  });

  const zone = thesis.regions.length ? thesis.regions.map((r) => REGIONS[r] ?? r).join(", ") : "France entière";
  return (
    <>
      <PageHeader
        kicker="Origination · thèse"
        title={thesis.name}
        subtitle={`${thesis.nafCodes.join(", ")} · ${zone} · CA ${thesis.caMinKeur !== null ? meur(thesis.caMinKeur) : "0"} – ${thesis.caMaxKeur !== null ? meur(thesis.caMaxKeur) : "∞"}`}
        message={
          summary.companies
            ? `${summary.priority} cibles prioritaires et ${summary.successionCandidates} dirigeants de 60 ans ou plus parmi ${summary.companies} entreprises de l'univers.`
            : "Univers vide : lancez l'import depuis les registres publics."
        }
      >
        <RefreshUniverse thesisId={thesis.id} label={thesis.refreshedAt ? "Rafraîchir l'univers" : "Importer l'univers"} />
      </PageHeader>

      {thesis.rationale ? <p className="mb-4 max-w-4xl text-sm text-muted-foreground">{thesis.rationale}</p> : null}

      <KpiStrip className="mb-6">
        <Stat label="Entreprises" value={int(summary.companies)} hint={thesis.totalResults ? `${int(thesis.totalResults)} au registre` : undefined} />
        <Stat label="Prioritaires" value={int(summary.priority)} hint="note globale ≥ 70" tone="proven" />
        <Stat label="Transmission" value={int(summary.successionCandidates)} hint="dirigeant ≥ 60 ans, hors groupe" />
        <Stat label="CA publié" value={int(summary.withRevenue)} hint={`${int(summary.withGrowth)} avec ≥ 2 exercices`} />
        <Stat label="Exclues" value={int(summary.excluded)} hint="procédure collective < 5 ans" />
      </KpiStrip>

      <div className="mb-3 flex flex-wrap gap-1">
        {(Object.keys(VIEWS) as View[]).map((v) => (
          <Link
            key={v}
            href={v === "tous" ? `/sourcing/${thesis.id}` : `/sourcing/${thesis.id}?vue=${v}`}
            className={cn(
              "rounded-sm border border-border px-2.5 py-1 text-xs text-muted-foreground hover:bg-surface-2",
              view === v && "border-primary bg-primary text-primary-foreground hover:bg-primary",
            )}
          >
            {VIEWS[v]}
          </Link>
        ))}
      </div>

      <Section
        title="Univers classé"
        number="01"
        unit="M€ · notes /100"
        flush
        description={`${shown.length} entreprises affichées${thesis.refreshedAt ? ` · import du ${date(thesis.refreshedAt)}` : ""}`}
        footnote="Note globale = 30 % taille & rentabilité + 30 % dynamique + 40 % transmission, sur les composantes disponibles. Dynamique : croissance annuelle moyenne du CA, calculable dès deux exercices publiés (l'historique s'enrichit à chaque import). Transmission : âge du dirigeant exécutif le plus âgé, ancienneté, actionnariat. Sources : API Recherche d'entreprises (Sirene, RNE), BODACC."
      >
        {shown.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8">#</TableHead>
                <TableHead>Entreprise</TableHead>
                <TableHead>Effectif</TableHead>
                <TableHead className="text-right">CA</TableHead>
                <TableHead className="text-right">Marge nette</TableHead>
                <TableHead className="text-right">Croissance</TableHead>
                <TableHead className="text-right">Dirigeant</TableHead>
                <TableHead>Globale</TableHead>
                <TableHead>Taille</TableHead>
                <TableHead>Dynamique</TableHead>
                <TableHead>Transmission</TableHead>
                <TableHead>Suivi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((r, i) => (
                <TableRow key={r.siren} className={r.scores.excluded ? "opacity-60" : ""}>
                  <TableCell className="text-subtle tabular">{i + 1}</TableCell>
                  <TableCell className="min-w-[240px]">
                    <Link href={`/sourcing/${thesis.id}/${r.siren}`} className="font-medium text-primary hover:underline">
                      {r.company.name}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      {r.company.naf} · {r.company.siegeCommune ?? "–"} ({r.company.siegeDepartement ?? "–"}) · {OWNERSHIP_LABEL[r.facts.ownership]}
                    </div>
                    {r.flags.length ? (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {r.flags.map((f) => (
                          <FlagBadge key={f} flag={f} />
                        ))}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {r.company.effectifTranche ? EFFECTIF_TRANCHES[r.company.effectifTranche]?.label : "–"}
                  </TableCell>
                  <TableCell className="text-right tabular whitespace-nowrap">
                    {meur(r.facts.caKeur)}
                    {r.facts.latestYear ? <div className="text-[11px] text-subtle">{r.facts.latestYear}</div> : null}
                  </TableCell>
                  <TableCell className={cn("text-right tabular", (r.facts.netMargin ?? 0) < 0 && "text-critical")}>{pct(r.facts.netMargin)}</TableCell>
                  <TableCell className="text-right tabular">{r.facts.cagr === null ? <span className="text-subtle">n.d.</span> : pct(r.facts.cagr)}</TableCell>
                  <TableCell className="text-right tabular whitespace-nowrap">
                    {r.facts.seniorExecutive ? `${r.facts.seniorExecutive.age} ans` : "–"}
                  </TableCell>
                  <TableCell>
                    <ScoreCell value={r.scores.global} strong />
                  </TableCell>
                  <TableCell>
                    <ScoreCell value={r.scores.taille} />
                  </TableCell>
                  <TableCell>
                    <ScoreCell value={r.scores.dynamique} />
                  </TableCell>
                  <TableCell>
                    <ScoreCell value={r.scores.transmission} />
                  </TableCell>
                  <TableCell>
                    <PipelineBadge status={r.pipeline?.status ?? null} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="px-5 py-6 text-sm text-muted-foreground">
            {summary.companies ? "Aucune entreprise dans cette vue." : "Aucune entreprise : importez l'univers depuis les registres."}
          </p>
        )}
      </Section>

      <form action={deleteThesisAction} className="mt-6 flex justify-end">
        <input type="hidden" name="thesisId" value={thesis.id} />
        <Button size="sm" variant="ghost" type="submit" className="text-muted-foreground">
          <Trash2 className="size-4" aria-hidden /> Supprimer la thèse
        </Button>
      </form>
      {view !== "tous" ? (
        <p className="mt-2 text-xs text-subtle">
          Filtre actif : <Badge variant="muted">{VIEWS[view]}</Badge>
        </p>
      ) : null}
    </>
  );
}
