"use server";
// Server Actions : lisent l'acteur courant (cookie), appellent lib/mutations.ts
// qui vérifie les droits, puis rafraîchissent l'affichage.
import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { ACTOR_COOKIE, resolveActor } from "@/lib/actors";
import { loadDataset, resetWorkDb } from "@/lib/db";
import {
  canImportReporting,
  changeStage,
  createInitiative,
  importReporting,
  prepareReporting,
  revokeL5,
  signDecision,
  updateTracking,
  validateL5,
  type MutationResult,
} from "@/lib/mutations";
import type { ReportingPreview } from "@/lib/reporting";
import type { Initiative, Stage } from "@/lib/types";

export type ActionState = MutationResult | null;

async function currentActor(): Promise<string> {
  const store = await cookies();
  return resolveActor(loadDataset().portcos, store.get(ACTOR_COOKIE)?.value).name;
}

function done(result: MutationResult): ActionState {
  if (result.ok) refresh();
  return result;
}

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Nombre saisi (virgule ou point décimal, espaces tolérés) ; vide -> null. */
function num(f: FormData, k: string): number | null {
  const raw = str(f, k).replace(/[\s  ]/g, "").replace(",", ".");
  return raw === "" ? null : Number(raw);
}

export async function setActorAction(formData: FormData) {
  const store = await cookies();
  store.set(ACTOR_COOKIE, str(formData, "actor"), { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  refresh();
}

export async function changeStageAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return done(changeStage(await currentActor(), str(formData, "id"), str(formData, "target") as Stage));
}

export async function signDecisionAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return done(signDecision(await currentActor(), str(formData, "id"), str(formData, "decision")));
}

export async function updateTrackingAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return done(
    updateTracking(await currentActor(), str(formData, "id"), {
      kpiBaseline: num(formData, "kpiBaseline"),
      kpiCurrent: num(formData, "kpiCurrent"),
      kpiTarget: num(formData, "kpiTarget"),
      ebitdaTarget: num(formData, "ebitdaTarget"),
      ebitdaForecast: num(formData, "ebitdaForecast"),
      status: str(formData, "status") as Initiative["status"],
    }),
  );
}

export async function validateL5Action(_: ActionState, formData: FormData): Promise<ActionState> {
  return done(validateL5(await currentActor(), str(formData, "id"), num(formData, "amount") ?? NaN));
}

export async function revokeL5Action(_: ActionState, formData: FormData): Promise<ActionState> {
  return done(revokeL5(await currentActor(), str(formData, "id"), str(formData, "reason")));
}

export async function createInitiativeAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return done(
    createInitiative(await currentActor(), {
      portcoId: str(formData, "portcoId"),
      name: str(formData, "name"),
      category: str(formData, "category"),
      isAi: formData.get("isAi") === "on",
      pnlLine: str(formData, "pnlLine"),
      mechanism: str(formData, "mechanism"),
      owner: str(formData, "owner"),
      kpiName: str(formData, "kpiName"),
    }),
  );
}

export async function resetDemoAction(): Promise<ActionState> {
  resetWorkDb();
  refresh();
  return { ok: true, message: "Données de démonstration restaurées." };
}

export type ImportState =
  | null
  | { stage: "preview"; portcoId: string; csv: string; preview: ReportingPreview; allowed: boolean }
  | { stage: "done"; result: MutationResult }
  | { stage: "error"; error: string };

export async function previewReportingAction(_: ImportState, formData: FormData): Promise<ImportState> {
  const portcoId = str(formData, "portcoId");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { stage: "error", error: "Choisissez un fichier CSV." };
  if (file.size > 2_000_000) return { stage: "error", error: "Fichier trop volumineux (2 Mo maximum)." };
  const csv = await file.text();
  const preview = prepareReporting(portcoId, csv);
  if (!preview) return { stage: "error", error: "Participation inconnue." };
  const portco = loadDataset().portcos.find((p) => p.id === portcoId)!;
  return { stage: "preview", portcoId, csv, preview, allowed: canImportReporting(await currentActor(), portco) };
}

export async function confirmImportAction(_: ImportState, formData: FormData): Promise<ImportState> {
  const result = importReporting(await currentActor(), str(formData, "portcoId"), String(formData.get("csv") ?? ""));
  if (result.ok) refresh();
  return { stage: "done", result };
}
