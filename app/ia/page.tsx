import { connection } from "next/server";
import Link from "next/link";
import { Info, ShieldCheck } from "lucide-react";
import { FunnelChart, PilotChart } from "@/components/charts/charts";
import { AlertBadges, StageBadge, StatusBadge } from "@/components/badges";
import { PageHeader } from "@/components/page-header";
import { Stat } from "@/components/stat";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MEASUREMENT_LABEL, MECHANISM_LABEL, date, hours, int, kpiValue, meur, multiple, pct } from "@/lib/format";
import { getAiOverview } from "@/lib/portfolio";

export default async function AiPage() {
  await connection();
  const { totals: t, funnel, initiatives } = getAiOverview();
  const noBaseline = initiatives.filter((r) => r.alerts.includes("no_baseline"));
  const unsigned = initiatives.filter((r) => r.alerts.includes("decision_unsigned"));
  const hoursOnly = initiatives.filter((r) => r.alerts.includes("hours_without_pnl"));

  return (
    <>
      <PageHeader
        title="Preuve de l'impact P&L de l'IA"
        subtitle={`${t.count} initiatives IA dans le portefeuille. Seul le stade L5, validé par le DAF de la participation, compte comme EBITDA prouvé.`}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          tone="proven"
          label="EBITDA IA prouvé (L5, validé DAF)"
          value={meur(t.provenEbitda)}
          hint={
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="size-3 text-good" aria-hidden /> Seul chiffre opposable au comité
            </span>
          }
        />
        <Stat label="EBITDA IA en prévision" value={meur(t.forecastEbitda)} hint={`Non prouvé · cible ${meur(t.targetEbitda)}`} />
        <Stat
          label="Dépense IA récurrente"
          value={`${meur(t.recurringCost)} / an`}
          hint={`Run + tokens · build cumulé ${meur(t.buildCost)}`}
        />
        <Stat
          label="EBITDA prouvé / dépense récurrente"
          value={t.provenToRecurringCost === null ? "–" : multiple(t.provenToRecurringCost)}
        />
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <Stat
          tone="activity"
          label="Heures « gagnées » sans conversion P&L"
          value={hours(t.hoursWithoutPnl)}
          hint="Métrique d'activité. Jamais comptée comme gain P&L tant qu'aucune décision ne les convertit."
        />
        <Stat label="Initiatives IA sans baseline" value={`${t.noBaseline}`} hint={noBaseline.map((r) => r.initiative.id).join(", ")} />
        <Stat
          label="Décision managériale non signée"
          value={`${t.unsignedDecision}`}
          hint={unsigned.map((r) => r.initiative.id).join(", ")}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Card>
          <CardHeader>
            <CardTitle>Entonnoir de preuve IA (L0 → L5)</CardTitle>
            <CardDescription>EBITDA cible, en prévision et prouvé par stade (axe en M€).</CardDescription>
          </CardHeader>
          <CardContent>
            <FunnelChart buckets={funnel} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <Info className="size-4 text-muted-foreground" aria-hidden /> Le piège des heures gagnées
            </CardTitle>
            <CardDescription>Heures déclarées par des initiatives sans EBITDA validé.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {hoursOnly.map((r) => (
              <div key={r.initiative.id} className="flex items-start justify-between gap-3 border-b border-border pb-2 last:border-0">
                <div>
                  <Link href={`/initiatives/${r.initiative.id}`} className="font-medium hover:underline">
                    {r.initiative.id} {r.initiative.name}
                  </Link>
                  <div className="text-xs text-muted-foreground">
                    {r.portcoName} · {r.initiative.managerial_decision || "Aucune décision managériale"}
                  </div>
                </div>
                <div className="tabular shrink-0 text-right">{hours(r.ai?.hours_saved_yr ?? 0)}</div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <h2 className="mb-3 mt-8 text-base font-semibold">Initiatives IA</h2>
      <div className="grid gap-4 xl:grid-cols-2">
        {initiatives.map((r) => {
          const i = r.initiative;
          const ai = r.ai!;
          const p = r.pilot;
          return (
            <Card key={i.id}>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <CardTitle>
                      <Link href={`/initiatives/${i.id}`} className="hover:underline">
                        <span className="text-subtle">{i.id}</span> {i.name}
                      </Link>
                    </CardTitle>
                    <CardDescription className="mt-1">
                      <Link href={`/participations/${i.portco_id}`} className="hover:underline">
                        {r.portcoName}
                      </Link>{" "}
                      · {ai.use_case} · {ai.tech_stack}
                    </CardDescription>
                  </div>
                  <div className="flex gap-1">
                    <StageBadge stage={i.stage} proven={r.proven !== 0} />
                    <StatusBadge status={i.status} />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm tabular sm:grid-cols-4">
                  <Field label="Prouvé (L5)" value={r.proven ? meur(r.proven) : "–"} strong={r.proven !== 0} />
                  <Field label="Prévision" value={meur(i.ebitda_forecast_keur)} />
                  <Field label="Cible" value={meur(i.ebitda_target_keur)} />
                  <Field label="Coût récurrent" value={`${meur(r.recurringCost)} / an`} />
                  <Field label="Mesure" value={MEASUREMENT_LABEL[ai.measurement_status]} />
                  <Field label="Mécanisme" value={MECHANISM_LABEL[i.conversion_mechanism] ?? i.conversion_mechanism} />
                  <Field label="Adoption" value={`${int(ai.users_active)} / ${int(ai.users_target)} (${pct(r.adoption, 0)})`} />
                  <Field label="Heures (activité)" value={hours(ai.hours_saved_yr)} />
                </div>

                <div className="text-sm">
                  <div className="text-xs text-muted-foreground">KPI · {i.kpi_name}</div>
                  <div className="tabular">
                    baseline {kpiValue(i.kpi_baseline)} → actuel {kpiValue(i.kpi_current)} · cible {kpiValue(i.kpi_target)}
                    {r.progress !== null ? ` · ${pct(r.progress, 0)} du chemin` : ""}
                  </div>
                </div>

                {p.series.length >= 2 ? (
                  <div>
                    <div className="mb-1 text-xs text-muted-foreground">
                      Pilote ({ai.pilot_scope}) vs témoin ({ai.control_scope}) · différence de différences{" "}
                      <span className={p.favourable ? "font-medium text-good-text" : "font-medium text-critical"}>
                        {kpiValue(p.diffInDiff)} {p.favourable ? "(favorable)" : "(défavorable)"}
                      </span>
                    </div>
                    <PilotChart series={p.series} kpiName={i.kpi_name} />
                  </div>
                ) : (
                  <p className="rounded-md bg-surface-2 px-3 py-2 text-xs text-muted-foreground">
                    Pas de série pilote / témoin : l&apos;impact ne peut pas être isolé.
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="text-muted-foreground">
                    Décision : {i.managerial_decision || "aucune"}{" "}
                    {i.decision_signed ? <Badge variant="good">signée</Badge> : <Badge variant="warning">non signée</Badge>}
                    {i.validated_by ? ` · validé par ${i.validated_by} le ${date(i.validated_at)}` : ""}
                  </div>
                  <AlertBadges alerts={r.alerts} />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  );
}

function Field({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={strong ? "font-semibold text-good-text" : undefined}>{value}</div>
    </div>
  );
}
