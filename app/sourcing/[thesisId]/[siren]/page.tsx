import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Section } from "@/components/section";
import { GenerateBrief, PipelineForm } from "@/components/sourcing/forms";
import { FlagBadge, ScoreCell } from "@/components/sourcing/labels";
import { KpiStrip, Stat } from "@/components/stat";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { date, meur, pct } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AUDITOR_ROLE, EFFECTIF_TRANCHES, REGIONS } from "@/lib/sourcing/referentiels";
import { OWNERSHIP_LABEL, netMargin, scoreCompany } from "@/lib/sourcing/scoring";
import { loadTarget, today } from "@/lib/sourcing/service";
import * as store from "@/lib/sourcing/store";

// Route dynamique alimentée par les registres : rendue à la demande.
export const instant = false;

export default async function TargetPage({ params }: PageProps<"/sourcing/[thesisId]/[siren]">) {
  await connection();
  const { thesisId, siren } = await params;
  const thesis = store.getThesis(Number(thesisId));
  if (!thesis || !/^\d{9}$/.test(siren)) notFound();
  const company = await loadTarget(siren);
  if (!company) notFound();

  const events = store.bodaccFor([siren]).get(siren) ?? [];
  const asOf = today();
  const scored = scoreCompany(company, thesis, events, asOf);
  const { facts: f, scores: s } = scored;
  const pipeline = store.pipelineFor(thesis.id).get(siren);
  const briefs = store.latestBriefs(siren, thesis.id);
  const checkedAt = store.bodaccCheckedAt(siren);
  const inUniverse = store.thesesOf(siren).includes(thesis.id);
  const asOfYear = Number(asOf.slice(0, 4));

  return (
    <>
      <PageHeader
        kicker={
          <Link href={`/sourcing/${thesis.id}`} className="hover:underline">
            {thesis.name}
          </Link>
        }
        title={company.name}
        subtitle={`SIREN ${siren} · ${company.naf ?? "–"} · ${[company.siegeCommune, company.siegeCodePostal].filter(Boolean).join(" ")}${company.siegeRegion ? `, ${REGIONS[company.siegeRegion] ?? company.siegeRegion}` : ""}`}
        message={
          s.excluded
            ? "Cible exclue : procédure collective publiée au BODACC depuis moins de 5 ans."
            : `Note globale ${s.global}/100 · ${OWNERSHIP_LABEL[f.ownership].toLowerCase()}${f.seniorExecutive ? ` · dirigeant exécutif de ${f.seniorExecutive.age} ans` : ""}.`
        }
      />
      {!inUniverse ? <p className="mb-4 text-xs text-subtle">Entreprise hors de l&apos;univers importé pour cette thèse : notée avec la boîte d&apos;achat de la thèse.</p> : null}
      {scored.flags.length ? (
        <div className="mb-4 flex flex-wrap gap-1.5">
          {scored.flags.map((x) => (
            <FlagBadge key={x} flag={x} />
          ))}
        </div>
      ) : null}

      <KpiStrip className="mb-6">
        <Stat label={`CA ${f.latestYear ?? ""}`} value={meur(f.caKeur)} hint={f.caKeur === null ? "non publié" : undefined} />
        <Stat label="Marge nette" value={pct(f.netMargin)} hint={f.resultatNetKeur !== null ? `RN ${meur(f.resultatNetKeur)}` : undefined} />
        <Stat
          label="Croissance CA"
          value={f.cagr === null ? "n.d." : pct(f.cagr)}
          hint={f.cagr === null ? "un seul exercice publié" : `TCAM ${f.cagrFromYear}-${f.cagrToYear}`}
        />
        <Stat
          label="Effectif"
          value={company.effectifTranche ? (EFFECTIF_TRANCHES[company.effectifTranche]?.label ?? "–") : "–"}
          hint={company.effectifYear ? `salariés (${company.effectifYear})` : "salariés"}
        />
        <Stat label="Ancienneté" value={f.companyAge !== null ? `${f.companyAge} ans` : "–"} hint={`créée le ${date(company.dateCreation)}`} />
      </KpiStrip>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Section
            title="Notes de sourcing"
            number="01"
            unit="/100"
            footnote={`Couverture des données : ${pct(s.coverage, 0)} des pondérations. Les notes priorisent le sourcing ; elles n'évaluent pas l'entreprise.`}
          >
            <dl className="grid gap-3 sm:grid-cols-4">
              {(
                [
                  ["Globale", s.global, true, "30 / 30 / 40 sur les composantes disponibles"],
                  ["Taille & rentabilité", s.taille, false, "CA dans la boîte d'achat (60 %), marge nette 0 → 10 % (40 %)"],
                  ["Dynamique", s.dynamique, false, "TCAM du CA : −5 % → 0, +20 % → 100"],
                  ["Transmission", s.transmission, false, "âge 50 → 68 ans (60 %), ancienneté 10 → 30 ans (20 %), actionnariat (20 %)"],
                ] as const
              ).map(([label, value, strong, how]) => (
                <div key={label}>
                  <dt className="label-caps">{label}</dt>
                  <dd className="mt-1">
                    <ScoreCell value={value} strong={strong} />
                  </dd>
                  <dd className="mt-1 text-[11px] leading-snug text-subtle">{how}</dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section
            title="Fiche cible"
            number="02"
            description="Prête pour le comité. Claude rédige à partir des faits calculés ci-contre, sans produire de chiffre."
            actions={<GenerateBrief thesisId={thesis.id} siren={siren} kind="fiche" hasOne={Boolean(briefs.fiche)} />}
            footnote={briefs.fiche ? `${briefs.fiche.mode === "llm" ? "Rédigée par Claude" : "Gabarit sans LLM"} le ${date(briefs.fiche.createdAt)}` : undefined}
          >
            {briefs.fiche ? (
              <div className="whitespace-pre-wrap text-sm leading-relaxed">{briefs.fiche.text}</div>
            ) : (
              <p className="text-sm text-muted-foreground">Aucune fiche rédigée pour cette thèse.</p>
            )}
          </Section>

          <Section
            title="Lettre d'approche au dirigeant"
            number="03"
            description="Ouvre sur la thèse du fonds, jamais sur sa taille ; ne cite ni l'âge du dirigeant ni les chiffres de l'entreprise."
            actions={
              <GenerateBrief thesisId={thesis.id} siren={siren} kind="lettre" hasOne={Boolean(briefs.lettre)} disabled={company.oppositionProspection} />
            }
            footnote={
              company.oppositionProspection
                ? "L'entreprise s'oppose à l'usage de ses données Sirene pour la prospection : pas de lettre générée."
                : briefs.lettre
                  ? `${briefs.lettre.mode === "llm" ? "Rédigée par Claude" : "Gabarit sans LLM"} le ${date(briefs.lettre.createdAt)}`
                  : undefined
            }
          >
            {briefs.lettre ? (
              <div className="whitespace-pre-wrap text-sm leading-relaxed">{briefs.lettre.text}</div>
            ) : (
              <p className="text-sm text-muted-foreground">Aucune lettre rédigée.</p>
            )}
          </Section>

          <Section title="Comptes publiés" number="04" unit="M€" flush footnote="Comptes déposés et non confidentiels (RNE). L'historique s'enrichit à chaque import.">
            {company.finances.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Exercice</TableHead>
                    <TableHead className="text-right">CA</TableHead>
                    <TableHead className="text-right">Résultat net</TableHead>
                    <TableHead className="text-right">Marge nette</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...company.finances].reverse().map((y) => {
                    const m = netMargin(y);
                    return (
                      <TableRow key={y.year}>
                        <TableCell className="tabular">{y.year}</TableCell>
                        <TableCell className="text-right tabular">{meur(y.caKeur)}</TableCell>
                        <TableCell className={cn("text-right tabular", (y.resultatNetKeur ?? 0) < 0 && "text-critical")}>{meur(y.resultatNetKeur)}</TableCell>
                        <TableCell className="text-right tabular">{pct(m)}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            ) : (
              <p className="px-5 py-4 text-sm text-muted-foreground">Aucun compte publié (confidentialité ou dépôt manquant).</p>
            )}
          </Section>
        </div>

        <div className="space-y-4">
          <Section title="Suivi" number="05" footnote={pipeline ? `Mis à jour par ${pipeline.updatedBy} le ${date(pipeline.updatedAt)}` : undefined}>
            <PipelineForm thesisId={thesis.id} siren={siren} status={pipeline?.status ?? "a_qualifier"} note={pipeline?.note ?? ""} />
          </Section>

          <Section title="Dirigeants" number="06" flush description={OWNERSHIP_LABEL[f.ownership]}>
            <Table>
              <TableBody>
                {company.officers
                  .filter((o) => !(o.role && AUDITOR_ROLE.test(o.role)))
                  .map((o, i) => (
                    <TableRow key={`${o.name}-${i}`}>
                      <TableCell>
                        <div className="font-medium">{o.name}</div>
                        <div className="text-xs text-muted-foreground">{o.role ?? "–"}</div>
                      </TableCell>
                      <TableCell className="text-right text-xs tabular">
                        {o.kind === "morale" ? (
                          o.siren ? (
                            <Link href={`/sourcing/${thesis.id}/${o.siren}`} className="text-primary hover:underline">
                              Holding · {o.siren}
                            </Link>
                          ) : (
                            <Badge variant="muted">Personne morale</Badge>
                          )
                        ) : o.birthYear ? (
                          `${asOfYear - o.birthYear} ans`
                        ) : (
                          "–"
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </Section>

          <Section
            title="Annonces BODACC"
            number="07"
            flush
            description="5 dernières années"
            footnote={checkedAt ? `Vérifié le ${date(checkedAt)}` : "BODACC non encore consulté (registre injoignable)."}
          >
            {events.length ? (
              <ul className="divide-y divide-border text-sm">
                {events.slice(0, 15).map((e, i) => (
                  <li key={i} className="px-5 py-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className={cn("font-medium", e.family === "collective" && "text-critical")}>{e.label}</span>
                      <span className="shrink-0 text-xs text-subtle tabular">{date(e.date)}</span>
                    </div>
                    {e.detail ? <div className="text-xs text-muted-foreground">{e.detail}</div> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-4 text-sm text-muted-foreground">Aucune annonce.</p>
            )}
          </Section>

          <p className="px-1 text-[11px] leading-relaxed text-subtle">
            Données publiques : Sirene (INSEE), RNE (INPI) via l&apos;API Recherche d&apos;entreprises, BODACC (DILA). Les données de dirigeants sont des données
            personnelles : usage limité à la qualification B2B, conformément au RGPD.
          </p>
        </div>
      </div>
    </>
  );
}
