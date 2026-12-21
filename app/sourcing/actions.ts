"use server";
// Server Actions du module Sourcing.
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/app/actions";
import { sourcingEnabled } from "@/lib/features";
import { getCurrentActor } from "@/lib/session";
import { generateBrief } from "@/lib/sourcing/brief";
import { EFFECTIF_TRANCHES, NAF_PATTERN, REGIONS } from "@/lib/sourcing/referentiels";
import { scoreCompany } from "@/lib/sourcing/scoring";
import { loadTarget, refreshThesis, today } from "@/lib/sourcing/service";
import * as store from "@/lib/sourcing/store";
import { PIPELINE_STATUSES, type PipelineStatus } from "@/lib/sourcing/types";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function guard() {
  if (!sourcingEnabled()) throw new Error("Module Sourcing désactivé.");
}

/** Montant saisi en M€ -> k€ ; vide -> null. */
function meurToKeur(raw: string): number | null {
  const s = raw.replace(/[\s  ]/g, "").replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 1000) : NaN;
}

export async function createThesisAction(_: ActionState, f: FormData): Promise<ActionState> {
  guard();
  await getCurrentActor();
  const name = str(f, "name");
  const nafCodes = [...new Set(str(f, "naf").toUpperCase().split(/[\s,;]+/).filter(Boolean))];
  const effectifTranches = f.getAll("tranche").map(String).filter((t) => t in EFFECTIF_TRANCHES);
  const regions = f.getAll("region").map(String).filter((r) => r in REGIONS);
  const caMinKeur = meurToKeur(str(f, "caMin"));
  const caMaxKeur = meurToKeur(str(f, "caMax"));

  if (!name) return { ok: false, error: "Donnez un nom à la thèse." };
  if (!nafCodes.length) return { ok: false, error: "Indiquez au moins un code NAF." };
  const bad = nafCodes.filter((c) => !NAF_PATTERN.test(c));
  if (bad.length) return { ok: false, error: `Code NAF invalide : ${bad.join(", ")} (format attendu : 33.12Z).` };
  if (Number.isNaN(caMinKeur) || Number.isNaN(caMaxKeur)) return { ok: false, error: "Bornes de CA invalides." };
  if (caMinKeur !== null && caMaxKeur !== null && caMinKeur > caMaxKeur) return { ok: false, error: "Le CA minimum dépasse le maximum." };

  const id = store.createThesis({ name, rationale: str(f, "rationale"), nafCodes, effectifTranches, regions, caMinKeur, caMaxKeur });
  redirect(`/sourcing/${id}`);
}

export async function deleteThesisAction(f: FormData) {
  guard();
  await getCurrentActor();
  store.deleteThesis(Number(str(f, "thesisId")));
  redirect("/sourcing");
}

export async function refreshThesisAction(_: ActionState, f: FormData): Promise<ActionState> {
  guard();
  await getCurrentActor();
  const thesis = store.getThesis(Number(str(f, "thesisId")));
  if (!thesis) return { ok: false, error: "Thèse introuvable." };
  try {
    const r = await refreshThesis(thesis);
    refresh();
    const zone = thesis.regions.length ? " avec siège dans la zone" : "";
    const capped = r.totalResults > r.scanned ? ` Seuls les ${r.scanned} premiers résultats sur ${r.totalResults} ont été lus : affinez la thèse.` : "";
    return {
      ok: true,
      message: `${r.imported} entreprises importées${zone} (${r.scanned} lues au registre).${capped}${r.bodaccOk ? "" : " BODACC injoignable : alertes à compléter depuis les fiches."}`,
    };
  } catch (e) {
    return { ok: false, error: `Import impossible : ${(e as Error).message}` };
  }
}

export async function setPipelineAction(_: ActionState, f: FormData): Promise<ActionState> {
  guard();
  const actor = await getCurrentActor();
  const status = str(f, "status") as PipelineStatus;
  if (!PIPELINE_STATUSES.includes(status)) return { ok: false, error: "Statut inconnu." };
  store.setPipeline(Number(str(f, "thesisId")), str(f, "siren"), status, str(f, "note"), actor.name);
  refresh();
  return { ok: true, message: "Suivi mis à jour." };
}

export async function generateBriefAction(_: ActionState, f: FormData): Promise<ActionState> {
  guard();
  const actor = await getCurrentActor();
  const kind = str(f, "kind") === "lettre" ? "lettre" : "fiche";
  const thesis = store.getThesis(Number(str(f, "thesisId")));
  const company = await loadTarget(str(f, "siren"));
  if (!thesis || !company) return { ok: false, error: "Thèse ou entreprise introuvable." };
  if (kind === "lettre" && company.oppositionProspection) {
    return { ok: false, error: "Cette entreprise s'oppose à la prospection commerciale (Sirene) : pas de lettre d'approche." };
  }
  const events = store.bodaccFor([company.siren]).get(company.siren) ?? [];
  const scored = scoreCompany(company, thesis, events, today());
  try {
    const { text, mode } = await generateBrief(kind, { thesis, company, scored, events });
    store.saveBrief({ siren: company.siren, thesisId: thesis.id, kind, text, mode }, actor.name);
    refresh();
    return { ok: true, message: mode === "llm" ? "Rédigé par Claude à partir des faits calculés." : "Gabarit sans LLM (aucune clé API configurée)." };
  } catch (e) {
    return { ok: false, error: `Rédaction impossible : ${(e as Error).message}` };
  }
}
