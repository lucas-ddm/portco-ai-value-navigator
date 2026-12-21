"use client";
import { useActionState, useState } from "react";
import { Plus } from "lucide-react";
import { createInitiativeAction } from "@/app/actions";
import { ActionForm, Feedback, inputClass, labelClass } from "@/components/forms/feedback";
import { Button } from "@/components/ui/button";
import { CATEGORY_LABEL, MECHANISM_LABEL, PNL_LABEL } from "@/lib/format";

export function NewInitiative({ portcos }: { portcos: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(createInitiativeAction, null);
  if (!open)
    return (
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus className="size-4" aria-hidden /> Nouvelle initiative
      </Button>
    );
  const opts = (o: Record<string, string>) =>
    Object.entries(o).map(([k, v]) => (
      <option key={k} value={k}>
        {v}
      </option>
    ));
  return (
    <ActionForm action={action} succeeded={state?.ok} resetOnSuccess className="w-full rounded-xl border border-border bg-surface p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className={`${labelClass} sm:col-span-2`}>
          Nom de l&apos;initiative
          <input name="name" required className={inputClass} placeholder="Ex. : Tarification dynamique des devis" />
        </label>
        <label className={labelClass}>
          Participation
          <select name="portcoId" className={inputClass}>
            {portcos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Responsable
          <input name="owner" required className={inputClass} placeholder="Ex. : Dir. commercial" />
        </label>
        <label className={labelClass}>
          Catégorie
          <select name="category" className={inputClass}>
            {opts(CATEGORY_LABEL)}
          </select>
        </label>
        <label className={labelClass}>
          Ligne P&amp;L
          <select name="pnlLine" className={inputClass}>
            {opts(PNL_LABEL)}
          </select>
        </label>
        <label className={labelClass}>
          Mécanisme de conversion
          <select name="mechanism" className={inputClass}>
            {opts(MECHANISM_LABEL)}
          </select>
        </label>
        <label className={labelClass}>
          Indicateur suivi
          <input name="kpiName" className={inputClass} placeholder="Ex. : Taux de transformation" />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isAi" className="size-4" /> Initiative IA
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          Créer l&apos;initiative
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Fermer
        </Button>
        <Feedback state={state} />
      </div>
    </ActionForm>
  );
}
