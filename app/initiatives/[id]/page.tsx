import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Circle, ShieldCheck, Sparkles } from "lucide-react";
import { PilotChart } from "@/components/charts/charts";
import { AlertBadges, EvidenceBadge, StageBadge, StatusBadge } from "@/components/badges";
import { PageHeader } from "@/components/page-header";
import { KpiStrip, Stat } from "@/components/stat";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ACTION_LABEL,
  CATEGORY_LABEL,
  STAGE_LABEL,
  EVIDENCE_LABEL,
  MEASUREMENT_LABEL,
  MECHANISM_LABEL,
  PNL_LABEL,
  date,
  dateTime,
  hours,
  int,
  kpiDelta,
  kpiDisplay,
  kpiIsShare,
  meur,
  pct,
} from "@/lib/format";
import { InitiativeActions } from "@/components/forms/initiative-actions";
import { STAGES, STAGE_REQUIREMENT, revokeL5Check, stageTransitionCheck, validateL5Check } from "@/lib/metrics";
import { getCurrentActor } from "@/lib/session";
import { getInitiativeDetail, listInitiativeIds } from "@/lib/portfolio";
import { cn } from "@/lib/utils";

export function generateStaticParams() {
  return listInitiativeIds().map((id) => ({ id }));
}

export default async function InitiativePage({ params }: PageProps<"/initiatives/[id]">) {
  await connection();
  const { id } = await params;
  const d = getInitiativeDetail(id);
  if (!d) notFound();
  const { initiative: i, portco, ai, evidence, pilot: p } = d;
  const stageIndex = STAGES.indexOf(i.stage);
  const share = kpiIsShare(i.kpi_name, [i.kpi_baseline, i.kpi_current, i.kpi_target]);
  const actor = await getCurrentActor();
  const nextStage = stageIndex < 4 ? STAGES[stageIndex + 1] : null;
  const prevStage = stageIndex > 0 && stageIndex < 5 ? STAGES[stageIndex - 1] : null;

  return (
    <>
      <PageHeader en="Initiative: what it should deliver, how its effect is measured against a control group, and the audit trail of its validation."
        kicker={`${i.is_ai ? "Initiative IA" : "Initiative"} · ${portco.name}`}
        title={i.name}
        message={
          <>
            {d.proven ? (
              <>
                Impact prouvé : <strong>{meur(d.proven)}</strong> d&apos;EBITDA, validé par {i.validated_by} (DAF).{" "}
              </>
            ) : (
              <>
                Prévision : <strong>{meur(i.ebitda_forecast_keur)}</strong> d&apos;EBITDA, non prouvée.{" "}
              </>
            )}
            Prochaine étape : <strong>{d.nextStep}</strong>.
          </>
        }
        subtitle={
          <>
            <Link href={`/participations/${portco.id}`} className="hover:underline">
              {portco.name}
            </Link>{" "}
            · {CATEGORY_LABEL[i.category] ?? i.category} · responsable {i.owner} · démarrée le {date(i.start_date)}
          </>
        }
      >
        <div className="flex flex-wrap gap-1">
          {i.is_ai ? (
            <Badge variant="outline">
              <Sparkles className="size-3 text-primary" aria-hidden /> IA
            </Badge>
          ) : null}
          <StageBadge stage={i.stage} proven={d.proven !== 0} />
          <StatusBadge status={i.status} />
        </div>
      </PageHeader>



      <KpiStrip className="mb-6">
        <Stat
          tone={d.proven ? "proven" : undefined}
          label="EBITDA prouvé (validé DAF)"
          value={d.proven ? meur(d.proven) : "–"}
          hint={d.quarantined ? `${meur(d.quarantined)} validés mais écartés : piste d'audit non conforme` : undefined}
        />
        <Stat label="EBITDA en prévision (non prouvé)" value={meur(i.ebitda_forecast_keur)} />
        <Stat label="EBITDA cible" value={meur(i.ebitda_target_keur)} />
        <Stat label="Impact cash" value={meur(i.cash_impact_keur)} />
      </KpiStrip>
      <Card className="mb-6">
        <CardContent>
          <ol className="grid grid-cols-6 gap-1" aria-label="Étapes de la preuve">
            {STAGES.map((s, k) => (
              <li key={s} className="flex flex-col items-center gap-1 text-center">
                <div className={cn("h-1.5 w-full rounded-full", k <= stageIndex ? "bg-primary" : "bg-surface-2")} />
                <span className={cn("text-[11px] leading-tight", k === stageIndex ? "font-semibold text-foreground" : "text-muted-foreground")}>
                  {k + 1}. {STAGE_LABEL[s]}
                </span>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[repeat(2,minmax(0,1fr))]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Conversion en P&amp;L</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-4 text-sm">
              <Field label="Ligne P&L" value={PNL_LABEL[i.pnl_line] ?? i.pnl_line} />
              <Field label="Mécanisme" value={MECHANISM_LABEL[i.conversion_mechanism] ?? i.conversion_mechanism} />
              <Field
                label={`Indicateur suivi : ${i.kpi_name}`}
                value={`${kpiDisplay(i.kpi_baseline, share)} → ${kpiDisplay(i.kpi_current, share)} (objectif ${kpiDisplay(i.kpi_target, share)})`}
              />
              <Field label="Avancement vers la cible" value={d.progress === null ? "–" : pct(d.progress, 0)} />
              <div className="col-span-2">
                <div className="text-xs text-muted-foreground">Décision managériale</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <span>{i.managerial_decision || "Aucune"}</span>
                  {i.decision_signed ? <Badge variant="good">signée</Badge> : <Badge variant="warning">non signée</Badge>}
                </div>
              </div>
              <div className="col-span-2">
                <AlertBadges alerts={d.alerts} />
              </div>
            </CardContent>
          </Card>

          {ai ? (
            <Card>
              <CardHeader>
                <CardTitle>Dispositif IA</CardTitle>
                <CardDescription>
                  {ai.use_case} · {ai.tech_stack}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
                <Field label="Coût de mise en place" value={meur(ai.build_cost_keur)} />
                <Field label="Coût d'exploitation" value={`${meur(ai.run_cost_keur_yr)} / an`} />
                <Field label="Usage du modèle d'IA" value={`${meur(ai.token_cost_keur_yr)} / an`} />
                <Field label="Adoption" value={`${int(ai.users_active)} / ${int(ai.users_target)} (${pct(d.adoption, 0)})`} />
                <Field label="Mesure" value={MEASUREMENT_LABEL[ai.measurement_status]} />
                <Field label="Heures déclarées (activité)" value={hours(ai.hours_saved_yr)} />
              </CardContent>
            </Card>
          ) : null}
        </div>

        <div className="flex flex-col gap-6">
          <Card className={cn(evidence.applicable && !evidence.conforming && "border-critical/50")}>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <ShieldCheck className="size-4 text-muted-foreground" aria-hidden /> Piste d&apos;audit
              </CardTitle>
              <CardDescription>
                La validation de l&apos;impact doit figurer au journal, signée par le DAF ({portco.cfo}), au montant enregistré
                {d.exitDate ? `, avant la cession du ${date(d.exitDate)}` : ""}.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {evidence.applicable ? (
                <div className="space-y-1">
                  {evidence.conforming ? <EvidenceBadge evidence={evidence} /> : null}
                  {evidence.issues.length ? (
                    <ul className="list-inside list-disc text-sm text-critical">
                      {evidence.issues.map((issue) => (
                        <li key={issue}>{EVIDENCE_LABEL[issue]}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Impact pas encore validé par le DAF : aucun EBITDA n&apos;est compté comme prouvé.</p>
              )}
              <ol className="relative space-y-4 border-l border-border pl-5">
                {d.trail.map((l) => (
                  <li key={l.id} className="relative text-sm">
                    <span className="absolute -left-[27px] top-0.5 bg-surface">
                      {l.action === "validate_L5" ? (
                        <CheckCircle2 className="size-4 text-good" aria-hidden />
                      ) : (
                        <Circle className="size-4 text-subtle" aria-hidden />
                      )}
                    </span>
                    <div className="font-medium">
                      {ACTION_LABEL[l.action] ?? l.action} · {l.actor}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {dateTime(l.ts)} · {l.detail}
                    </div>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Effet mesuré : groupe pilote contre groupe témoin</CardTitle>
              {ai?.pilot_scope ? (
                <CardDescription>
                  Pilote (avec l&apos;outil) : {ai.pilot_scope} · témoin (sans) : {ai.control_scope}
                </CardDescription>
              ) : null}
            </CardHeader>
            <CardContent>
              {p.series.length >= 2 ? (
                <>
                  <p className="mb-2 text-xs text-muted-foreground">
                    Effet net de l&apos;outil sur « {i.kpi_name} » (évolution du pilote moins celle du témoin) :{" "}
                    <span className={p.favourable ? "font-medium text-good-text" : "font-medium text-critical"}>
                      {kpiDelta(p.diffInDiff ?? 0, share)} par rapport au témoin, {p.favourable ? "dans le sens recherché" : "dans le mauvais sens"}
                    </span>
                  </p>
                  <PilotChart series={p.series} kpiName={i.kpi_name} percent={share} />
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Pas de comparaison avec un groupe témoin : l&apos;effet de l&apos;outil ne peut pas être isolé.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Faire avancer l&apos;initiative</CardTitle>
          <CardDescription>
            Rôle de démonstration : <strong>{actor.name}</strong> (modifiable dans le menu). Chaque action est inscrite au journal d&apos;audit.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <InitiativeActions
            initiative={i}
            measurementStatus={ai?.measurement_status ?? null}
            cfo={portco.cfo}
            actorName={actor.name}
            frozen={d.exitDate !== null}
            version={d.trail.length}
            next={nextStage ? { stage: nextStage, requirement: STAGE_REQUIREMENT[nextStage], check: stageTransitionCheck(i, nextStage, d.exitDate, ai) } : null}
            prev={prevStage ? { stage: prevStage, check: stageTransitionCheck(i, prevStage, d.exitDate, ai) } : null}
            validate={validateL5Check(i, portco, actor.name, 1, ai, d.exitDate)}
            revoke={revokeL5Check(i, portco, actor.name)}
          />
        </CardContent>
      </Card>
    </>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-0.5">{value}</div>
    </div>
  );
}
