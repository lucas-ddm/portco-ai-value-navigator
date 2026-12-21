"use client";
import { useActionState } from "react";
import { ArrowLeft, ArrowRight, Lock, ShieldCheck } from "lucide-react";
import {
  changeStageAction,
  revokeL5Action,
  signDecisionAction,
  updateTrackingAction,
  validateL5Action,
} from "@/app/actions";
import { ActionForm, Feedback, inputClass, labelClass } from "@/components/forms/feedback";
import { Button } from "@/components/ui/button";
import { MEASUREMENT_LABEL, STAGE_LABEL, STATUS_LABEL } from "@/lib/format";
import type { TransitionCheck } from "@/lib/metrics";
import type { AiInitiative, Initiative, Stage } from "@/lib/types";

export type InitiativeActionsProps = {
  initiative: Initiative;
  measurementStatus: AiInitiative["measurement_status"] | null; // null : initiative hors IA
  cfo: string;
  actorName: string;
  frozen: boolean;
  next: { stage: Stage; requirement: string; check: TransitionCheck } | null;
  prev: { stage: Stage; check: TransitionCheck } | null;
  validate: TransitionCheck; // conditions hors montant
  revoke: TransitionCheck;
  version: number; // change à chaque écriture : réinitialise les champs
};

export function InitiativeActions(p: InitiativeActionsProps) {
  const i = p.initiative;
  const [stageState, stageAction, stagePending] = useActionState(changeStageAction, null);
  const [decisionState, decisionAction, decisionPending] = useActionState(signDecisionAction, null);
  const [trackState, trackAction, trackPending] = useActionState(updateTrackingAction, null);
  const [validState, validAction, validPending] = useActionState(validateL5Action, null);
  const [revokeState, revokeAction, revokePending] = useActionState(revokeL5Action, null);

  if (p.frozen)
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Lock className="size-4" aria-hidden /> Participation cédée : le registre est figé.
      </p>
    );

  const isCfo = p.actorName === p.cfo;

  return (
    <div className="space-y-6">
      {/* Stade */}
      <section className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Étape</h4>
        <div className="flex flex-wrap gap-2">
          {p.prev ? (
            <ActionForm action={stageAction}>
              <input type="hidden" name="id" value={i.id} />
              <input type="hidden" name="target" value={p.prev.stage} />
              <Button type="submit" variant="outline" size="sm" disabled={stagePending || !p.prev.check.allowed}>
                <ArrowLeft className="size-3.5" aria-hidden /> Revenir à « {STAGE_LABEL[p.prev.stage]} »
              </Button>
            </ActionForm>
          ) : null}
          {p.next ? (
            <ActionForm action={stageAction}>
              <input type="hidden" name="id" value={i.id} />
              <input type="hidden" name="target" value={p.next.stage} />
              <Button type="submit" size="sm" disabled={stagePending || !p.next.check.allowed}>
                Passer à « {STAGE_LABEL[p.next.stage]} » <ArrowRight className="size-3.5" aria-hidden />
              </Button>
            </ActionForm>
          ) : null}
        </div>
        {i.stage === "L5" ? (
          <p className="text-xs text-muted-foreground">Dernière étape atteinte : impact validé par le DAF.</p>
        ) : null}
        {p.next ? (
          <p className="text-xs text-muted-foreground">
            Condition pour l&apos;étape « {STAGE_LABEL[p.next.stage]} » : {p.next.requirement}.
            {!p.next.check.allowed ? <span className="text-critical"> Manque : {p.next.check.reasons.join(" ")}</span> : null}
          </p>
        ) : null}
        <Feedback state={stageState} />
      </section>

      {/* Suivi */}
      <section className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Suivi de l&apos;indicateur et de l&apos;EBITDA</h4>
        <ActionForm key={p.version} action={trackAction} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <input type="hidden" name="id" value={i.id} />
          <Num name="kpiBaseline" label="Indicateur : départ" value={i.kpi_baseline} />
          <Num name="kpiCurrent" label="Indicateur : actuel" value={i.kpi_current} />
          <Num name="kpiTarget" label="Indicateur : objectif" value={i.kpi_target} />
          <Num name="ebitdaTarget" label="Objectif d'EBITDA (k€)" value={i.ebitda_target_keur} />
          <Num name="ebitdaForecast" label="Prévision d'EBITDA (k€)" value={i.ebitda_forecast_keur} readOnly={i.stage === "L5"} />
          <label className={labelClass}>
            Statut
            <select name="status" defaultValue={i.status} className={inputClass}>
              {Object.entries(STATUS_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          {p.measurementStatus ? (
            <label className={labelClass}>
              Mesure (IA)
              <select name="measurementStatus" defaultValue={p.measurementStatus} className={inputClass}>
                {Object.entries(MEASUREMENT_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <div className="col-span-full flex items-center gap-3">
            <Button type="submit" variant="outline" size="sm" disabled={trackPending}>
              Enregistrer
            </Button>
            <Feedback state={trackState} />
          </div>
        </ActionForm>
        <p className="text-[11px] text-subtle">Montants saisis en k€ (unité de stockage), affichés en M€.</p>
      </section>

      {/* Décision */}
      <section className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Décision managériale</h4>
        <ActionForm key={p.version} action={decisionAction} className="flex flex-col gap-2 sm:flex-row">
          <input type="hidden" name="id" value={i.id} />
          <input
            name="decision"
            defaultValue={i.managerial_decision}
            placeholder="Ex. : gel de 12 recrutements au budget 2027"
            className={inputClass}
            aria-label="Décision managériale"
          />
          <Button type="submit" variant="outline" size="sm" disabled={decisionPending}>
            {i.decision_signed ? "Mettre à jour" : "Signer la décision"}
          </Button>
        </ActionForm>
        <p className="text-[11px] text-subtle">
          Sans décision qui convertit le gain (suppression de coût, gel d&apos;embauche, hausse de prix), il n&apos;y a pas d&apos;EBITDA.
        </p>
        <Feedback state={decisionState} />
      </section>

      {/* Validation DAF */}
      <section className="space-y-2 rounded-lg border border-border p-3">
        <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <ShieldCheck className="size-3.5" aria-hidden /> Validation de l&apos;impact · réservée à {p.cfo} (DAF)
        </h4>
        {i.stage === "L5" ? (
          <ActionForm key={p.version} action={revokeAction} className="flex flex-col gap-2 sm:flex-row">
            <input type="hidden" name="id" value={i.id} />
            <input name="reason" placeholder="Motif du retrait de la validation" className={inputClass} aria-label="Motif" />
            <Button type="submit" variant="outline" size="sm" disabled={revokePending || !p.revoke.allowed}>
              Retirer la validation
            </Button>
          </ActionForm>
        ) : (
          <ActionForm key={p.version} action={validAction} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <input type="hidden" name="id" value={i.id} />
            <label className={labelClass}>
              Impact EBITDA constaté (k€/an)
              <input
                name="amount"
                inputMode="decimal"
                defaultValue={i.ebitda_forecast_keur ?? ""}
                className={inputClass}
              />
            </label>
            <Button type="submit" size="sm" disabled={validPending || !p.validate.allowed}>
              Valider l&apos;impact
            </Button>
          </ActionForm>
        )}
        {i.stage !== "L5" && !p.validate.allowed ? (
          <ul className="list-inside list-disc text-xs text-muted-foreground">
            {p.validate.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        ) : null}
        {i.stage === "L5" && !isCfo ? <p className="text-xs text-muted-foreground">{p.revoke.reasons.join(" ")}</p> : null}
        <Feedback state={validState} />
        <Feedback state={revokeState} />
      </section>
    </div>
  );
}

function Num({ name, label, value, readOnly }: { name: string; label: string; value: number | null; readOnly?: boolean }) {
  return (
    <label className={labelClass}>
      {label}
      <input name={name} inputMode="decimal" defaultValue={value ?? ""} readOnly={readOnly} className={inputClass} />
    </label>
  );
}
