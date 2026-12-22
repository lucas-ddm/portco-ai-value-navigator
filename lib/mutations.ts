// Écritures dans la base de travail. Chaque modification d'initiative est
// inscrite au journal d'audit dans la même transaction. Les règles (qui peut
// faire quoi, à quelles conditions) sont des fonctions pures de lib/metrics.ts.
import { OPERATIONS_ACTOR } from "./actors";
import { MEASUREMENT_LABEL, STAGE_LABEL, STATUS_LABEL } from "./format";
import { loadDataset, withWorkDb } from "./db";
import { exitDateOf, revokeL5Check, stageTransitionCheck, validateL5Check } from "./metrics";
import { parseReportingCsv, previewReporting, type ReportingPreview } from "./reporting";
import type { AiInitiative, Dataset, Initiative, Stage } from "./types";

export type MutationResult = { ok: true; message: string } | { ok: false; error: string };

const fail = (error: string): MutationResult => ({ ok: false, error });

/** Horodatage local (Paris), au format du journal existant : AAAA-MM-JJTHH:MM:SS. */
function nowIso(): string {
  return new Date().toLocaleString("sv-SE", { timeZone: "Europe/Paris" }).replace(" ", "T");
}

function context(initiativeId: string) {
  const data: Dataset = loadDataset();
  const initiative = data.initiatives.find((i) => i.id === initiativeId);
  if (!initiative) return null;
  const portco = data.portcos.find((p) => p.id === initiative.portco_id)!;
  const ai = data.aiInitiatives.find((a) => a.initiative_id === initiativeId) ?? null;
  return { data, initiative, portco, ai, exitDate: exitDateOf(data.valuations, portco.id) };
}

type Db = Parameters<Parameters<typeof withWorkDb>[0]>[0];

function log(db: Db, actor: string, entityId: string, action: string, detail: string) {
  db.prepare("INSERT INTO audit_log (ts, actor, entity, entity_id, action, detail) VALUES (?, ?, 'initiative', ?, ?, ?)").run(
    nowIso(),
    actor,
    entityId,
    action,
    detail,
  );
}

const fmtK = (x: number) => `${Math.round(x).toLocaleString("fr-FR").replace(/ | /g, " ")} k€`;

export function changeStage(actor: string, initiativeId: string, target: Stage): MutationResult {
  const c = context(initiativeId);
  if (!c) return fail("Initiative inconnue.");
  const check = stageTransitionCheck(c.initiative, target, c.exitDate, c.ai);
  if (!check.allowed) return fail(check.reasons.join(" "));
  withWorkDb((db) => {
    db.prepare("UPDATE initiatives SET stage = ? WHERE id = ?").run(target, initiativeId);
    log(db, actor, initiativeId, "stage_change", `Étape « ${STAGE_LABEL[c.initiative.stage]} » → « ${STAGE_LABEL[target]} »`);
  });
  return { ok: true, message: `Étape « ${STAGE_LABEL[target]} » atteinte.` };
}

export function signDecision(actor: string, initiativeId: string, decision: string): MutationResult {
  const c = context(initiativeId);
  if (!c) return fail("Initiative inconnue.");
  const text = decision.trim();
  if (text.length < 5) return fail("Décrivez la décision managériale (5 caractères minimum).");
  if (c.exitDate) return fail("Participation cédée : le registre est figé.");
  withWorkDb((db) => {
    db.prepare("UPDATE initiatives SET managerial_decision = ?, decision_signed = 1 WHERE id = ?").run(text, initiativeId);
    log(db, actor, initiativeId, "decision_signed", `Décision signée : ${text}`);
  });
  return { ok: true, message: "Décision managériale signée." };
}

export type KpiUpdate = {
  kpiBaseline: number | null;
  kpiCurrent: number | null;
  kpiTarget: number | null;
  ebitdaTarget: number | null;
  ebitdaForecast: number | null;
  status: Initiative["status"];
  /** Initiative IA uniquement : état de la mesure (baseline, pilote, mesurée contre témoin). */
  measurementStatus?: AiInitiative["measurement_status"];
};

export function updateTracking(actor: string, initiativeId: string, u: KpiUpdate): MutationResult {
  const c = context(initiativeId);
  if (!c) return fail("Initiative inconnue.");
  if (c.exitDate) return fail("Participation cédée : le registre est figé.");
  if (c.initiative.stage === "L5" && u.ebitdaForecast !== c.initiative.ebitda_forecast_keur)
    return fail("Initiative validée : la prévision ne se modifie plus (révoquer d'abord).");
  for (const [k, v] of Object.entries(u)) {
    if (typeof v === "number" && !Number.isFinite(v)) return fail(`Valeur invalide : ${k}.`);
  }
  if (!["on_track", "at_risk", "off_track", "done"].includes(u.status)) return fail("Statut invalide.");
  if (u.measurementStatus && !["no_baseline", "baseline", "pilot_running", "measured"].includes(u.measurementStatus))
    return fail("Statut de mesure invalide.");
  if (u.measurementStatus && !c.ai) return fail("Statut de mesure réservé aux initiatives IA.");
  const i = c.initiative;
  const changes: string[] = [];
  const diff = (label: string, before: unknown, after: unknown) => {
    if (before !== after) changes.push(`${label} ${before ?? "–"} → ${after ?? "–"}`);
  };
  diff("indicateur de départ", i.kpi_baseline, u.kpiBaseline);
  diff("indicateur actuel", i.kpi_current, u.kpiCurrent);
  diff("indicateur objectif", i.kpi_target, u.kpiTarget);
  diff("objectif d'EBITDA (k€)", i.ebitda_target_keur, u.ebitdaTarget);
  diff("prévision d'EBITDA (k€)", i.ebitda_forecast_keur, u.ebitdaForecast);
  if (i.status !== u.status) changes.push(`statut ${STATUS_LABEL[i.status]} → ${STATUS_LABEL[u.status]}`);
  const measurementChanged = Boolean(c.ai && u.measurementStatus && u.measurementStatus !== c.ai.measurement_status);
  if (measurementChanged)
    changes.push(`mesure « ${MEASUREMENT_LABEL[c.ai!.measurement_status]} » → « ${MEASUREMENT_LABEL[u.measurementStatus!]} »`);
  if (!changes.length) return { ok: true, message: "Aucun changement." };
  withWorkDb((db) => {
    db.prepare(
      `UPDATE initiatives SET kpi_baseline = ?, kpi_current = ?, kpi_target = ?, ebitda_target_keur = ?,
       ebitda_forecast_keur = ?, status = ? WHERE id = ?`,
    ).run(u.kpiBaseline, u.kpiCurrent, u.kpiTarget, u.ebitdaTarget, u.ebitdaForecast, u.status, initiativeId);
    if (measurementChanged)
      db.prepare("UPDATE ai_initiatives SET measurement_status = ? WHERE initiative_id = ?").run(u.measurementStatus, initiativeId);
    log(db, actor, initiativeId, "tracking_update", changes.join(" · "));
  });
  return { ok: true, message: "Suivi mis à jour." };
}

export function validateL5(actor: string, initiativeId: string, amountKeur: number): MutationResult {
  const c = context(initiativeId);
  if (!c) return fail("Initiative inconnue.");
  const check = validateL5Check(c.initiative, c.portco, actor, amountKeur, c.ai, c.exitDate);
  if (!check.allowed) return fail(check.reasons.join(" "));
  const ts = nowIso();
  withWorkDb((db) => {
    db.prepare(
      "UPDATE initiatives SET stage = 'L5', ebitda_validated_keur = ?, validated_by = ?, validated_at = ? WHERE id = ?",
    ).run(amountKeur, actor, ts.slice(0, 10), initiativeId);
    log(db, actor, initiativeId, "validate_L5", `Impact EBITDA validé : ${fmtK(amountKeur)}`);
  });
  return { ok: true, message: "Impact EBITDA validé par le DAF." };
}

export function revokeL5(actor: string, initiativeId: string, reason: string): MutationResult {
  const c = context(initiativeId);
  if (!c) return fail("Initiative inconnue.");
  const check = revokeL5Check(c.initiative, c.portco, actor);
  if (!check.allowed) return fail(check.reasons.join(" "));
  if (reason.trim().length < 5) return fail("Indiquez le motif de la révocation.");
  withWorkDb((db) => {
    db.prepare(
      "UPDATE initiatives SET stage = 'L4', ebitda_validated_keur = NULL, validated_by = NULL, validated_at = NULL WHERE id = ?",
    ).run(initiativeId);
    log(db, actor, initiativeId, "revoke_L5", `Validation révoquée : ${reason.trim()}`);
  });
  return { ok: true, message: "Validation retirée : retour à l'étape « Déployée »." };
}

export type NewInitiative = {
  portcoId: string;
  name: string;
  category: string;
  isAi: boolean;
  pnlLine: string;
  mechanism: string;
  owner: string;
  kpiName: string;
};

export function createInitiative(actor: string, n: NewInitiative): MutationResult {
  const data = loadDataset();
  const portco = data.portcos.find((p) => p.id === n.portcoId);
  if (!portco) return fail("Participation inconnue.");
  if (exitDateOf(data.valuations, portco.id)) return fail("Participation cédée : pas de nouvelle initiative.");
  if (n.name.trim().length < 3) return fail("Nom trop court.");
  if (!n.owner.trim()) return fail("Indiquez un responsable.");
  const max = Math.max(...data.initiatives.map((i) => Number(i.id.slice(1))));
  const id = `I${String(max + 1).padStart(2, "0")}`;
  const today = nowIso().slice(0, 10);
  const kpi = n.kpiName.trim();
  withWorkDb((db) => {
    db.prepare(
      `INSERT INTO initiatives (id, portco_id, name, category, is_ai, pnl_line, conversion_mechanism, owner, start_date,
        stage, status, kpi_name, kpi_baseline, kpi_target, kpi_current, ebitda_target_keur, ebitda_forecast_keur,
        ebitda_validated_keur, cash_impact_keur, managerial_decision, decision_signed, validated_by, validated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'L0', 'on_track', ?, NULL, NULL, NULL, 0, 0, NULL, 0, '', 0, NULL, NULL)`,
    ).run(id, portco.id, n.name.trim(), n.category, n.isAi ? 1 : 0, n.pnlLine, n.mechanism, n.owner.trim(), today, kpi);
    if (n.isAi) {
      db.prepare(
        `INSERT INTO ai_initiatives (initiative_id, use_case, tech_stack, build_cost_keur, run_cost_keur_yr,
          token_cost_keur_yr, users_target, users_active, measurement_status, pilot_scope, control_scope, hours_saved_yr)
         VALUES (?, ?, '', 0, 0, 0, 0, 0, 'no_baseline', '', '', 0)`,
      ).run(id, n.name.trim());
    }
    log(db, actor, id, "create", "Création (étape « Idée »)");
  });
  return { ok: true, message: `Initiative ${id} créée.` };
}

// ------------------------------------------------------------ Import reporting

/** Mois courant (Paris), AAAA-MM. */
export function currentPeriod(): string {
  return nowIso().slice(0, 7);
}

export function canImportReporting(actor: string, portco: { cfo: string }): boolean {
  return actor === portco.cfo || actor === OPERATIONS_ACTOR;
}

export function prepareReporting(portcoId: string, csv: string): ReportingPreview | null {
  const data = loadDataset();
  const portco = data.portcos.find((p) => p.id === portcoId);
  if (!portco) return null;
  return previewReporting(
    portcoId,
    parseReportingCsv(csv),
    data.financials.filter((f) => f.portco_id === portcoId),
    { today: currentPeriod(), realized: exitDateOf(data.valuations, portcoId) !== null },
  );
}

export function importReporting(actor: string, portcoId: string, csv: string): MutationResult {
  const data = loadDataset();
  const portco = data.portcos.find((p) => p.id === portcoId);
  if (!portco) return fail("Participation inconnue.");
  if (!canImportReporting(actor, portco))
    return fail(`Import réservé au DAF de ${portco.name} (${portco.cfo}) ou à l'équipe opérations.`);
  const preview = prepareReporting(portcoId, csv)!;
  if (!preview.canImport) return fail("Le fichier contient des erreurs bloquantes : corrigez-les puis recommencez.");
  withWorkDb((db) => {
    const upsert = db.prepare(
      "INSERT INTO financials (portco_id, period, version, metric, value) VALUES (?, ?, ?, ?, ?) " +
        "ON CONFLICT (portco_id, period, version, metric) DO UPDATE SET value = excluded.value",
    );
    for (const r of preview.rows) upsert.run(r.portco_id, r.period, r.version, r.metric, r.value);
    db.prepare("INSERT INTO audit_log (ts, actor, entity, entity_id, action, detail) VALUES (?, ?, 'portco', ?, 'reporting_import', ?)").run(
      nowIso(),
      actor,
      portcoId,
      `Reporting ${preview.periods[0]} → ${preview.periods[preview.periods.length - 1]} : ${preview.created} valeurs ajoutées, ${preview.updated.length} modifiées` +
        (preview.issues.length ? `, ${preview.issues.length} alerte(s) acceptée(s)` : ""),
    );
  });
  return { ok: true, message: `Reporting importé : ${preview.created} valeurs ajoutées, ${preview.updated.length} modifiées.` };
}
