"use client";
import { useActionState, useState } from "react";
import { FileText, Mail, Plus, RefreshCw } from "lucide-react";
import { createThesisAction, generateBriefAction, refreshThesisAction, setPipelineAction } from "@/app/sourcing/actions";
import { ActionForm, Feedback, inputClass, labelClass } from "@/components/forms/feedback";
import { Button } from "@/components/ui/button";
import { EFFECTIF_TRANCHES, MID_MARKET_TRANCHES, NICHES_EXEMPLES, REGIONS } from "@/lib/sourcing/referentiels";
import type { PipelineStatus } from "@/lib/sourcing/types";
import { PIPELINE_LABEL } from "./labels";

export function NewThesis() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(createThesisAction, null);
  if (!open)
    return (
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus className="size-4" aria-hidden /> Nouvelle thèse
      </Button>
    );
  return (
    <ActionForm action={action} className="w-full border border-border bg-surface p-4">
      <div className="grid gap-3 md:grid-cols-2">
        <label className={labelClass}>
          Nom de la thèse
          <input name="name" required className={inputClass} placeholder="Ex. : Laboratoires d'essais — Grand Ouest" />
        </label>
        <label className={labelClass}>
          Codes NAF (séparés par des virgules)
          <input name="naf" required className={inputClass} placeholder="71.20B, 33.12Z" list="naf-exemples" />
          <datalist id="naf-exemples">
            {NICHES_EXEMPLES.map((n) => (
              <option key={n.code} value={n.code}>
                {n.label}
              </option>
            ))}
          </datalist>
        </label>
        <label className={`${labelClass} md:col-span-2`}>
          Pourquoi cette thèse (une phrase, reprise dans les lettres d&apos;approche)
          <textarea
            name="rationale"
            rows={2}
            className={`${inputClass} h-auto py-1.5`}
            placeholder="Ex. : Consolider un marché fragmenté de PME techniques à revenus récurrents."
          />
        </label>
        <label className={labelClass}>
          CA minimum (M€)
          <input name="caMin" inputMode="decimal" className={inputClass} defaultValue="5" />
        </label>
        <label className={labelClass}>
          CA maximum (M€)
          <input name="caMax" inputMode="decimal" className={inputClass} defaultValue="50" />
        </label>
        <fieldset className={labelClass}>
          <legend className="mb-1">Effectif salarié</legend>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-foreground">
            {Object.entries(EFFECTIF_TRANCHES)
              .filter(([k]) => Number(k) >= 11 && Number(k) <= 42)
              .map(([k, t]) => (
                <label key={k} className="flex items-center gap-1 text-xs">
                  <input type="checkbox" name="tranche" value={k} defaultChecked={MID_MARKET_TRANCHES.includes(k)} /> {t.label}
                </label>
              ))}
          </div>
        </fieldset>
        <label className={labelClass}>
          Régions du siège (aucune = France entière)
          <select name="region" multiple size={5} className={`${inputClass} h-auto`}>
            {Object.entries(REGIONS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Button size="sm" type="submit" disabled={pending}>
          {pending ? "Création…" : "Créer la thèse"}
        </Button>
        <Button size="sm" type="button" variant="outline" onClick={() => setOpen(false)}>
          Annuler
        </Button>
        <Feedback state={state} />
      </div>
    </ActionForm>
  );
}

export function RefreshUniverse({ thesisId, label }: { thesisId: number; label: string }) {
  const [state, action, pending] = useActionState(refreshThesisAction, null);
  return (
    <ActionForm action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="thesisId" value={thesisId} />
      <Button size="sm" type="submit" disabled={pending}>
        <RefreshCw className={`size-4 ${pending ? "animate-spin" : ""}`} aria-hidden />
        {pending ? "Interrogation des registres…" : label}
      </Button>
      <Feedback state={state} />
    </ActionForm>
  );
}

export function PipelineForm({ thesisId, siren, status, note }: { thesisId: number; siren: string; status: PipelineStatus; note: string }) {
  const [state, action, pending] = useActionState(setPipelineAction, null);
  return (
    <ActionForm action={action} className="grid gap-2">
      <input type="hidden" name="thesisId" value={thesisId} />
      <input type="hidden" name="siren" value={siren} />
      <label className={labelClass}>
        Statut
        <select name="status" defaultValue={status} className={inputClass}>
          {Object.entries(PIPELINE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label className={labelClass}>
        Note
        <textarea name="note" defaultValue={note} rows={3} className={`${inputClass} h-auto py-1.5`} placeholder="Contact, source, prochaine étape…" />
      </label>
      <div className="flex items-center gap-3">
        <Button size="sm" type="submit" disabled={pending}>
          Enregistrer
        </Button>
        <Feedback state={state} />
      </div>
    </ActionForm>
  );
}

export function GenerateBrief({ thesisId, siren, kind, disabled, hasOne }: { thesisId: number; siren: string; kind: "fiche" | "lettre"; disabled?: boolean; hasOne: boolean }) {
  const [state, action, pending] = useActionState(generateBriefAction, null);
  const Icon = kind === "fiche" ? FileText : Mail;
  const what = kind === "fiche" ? "la fiche cible" : "la lettre d'approche";
  return (
    <ActionForm action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="thesisId" value={thesisId} />
      <input type="hidden" name="siren" value={siren} />
      <input type="hidden" name="kind" value={kind} />
      <Button size="sm" type="submit" variant={hasOne ? "outline" : "default"} disabled={pending || disabled}>
        <Icon className="size-4" aria-hidden />
        {pending ? "Rédaction…" : `${hasOne ? "Régénérer" : "Rédiger"} ${what}`}
      </Button>
      <Feedback state={state} />
    </ActionForm>
  );
}
