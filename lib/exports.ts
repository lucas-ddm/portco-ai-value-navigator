// Exports CSV (séparateur « ; », virgule décimale, BOM UTF-8 : ouverture directe dans Excel).
// Montants en M€ à une décimale, comme à l'écran. Aucun calcul : on reprend lib/portfolio.ts.
import { ALERT_LABEL, EVIDENCE_LABEL, STAGE_LABEL, STATUS_LABEL } from "./format";
import { getAuditJournal, getFundOverview, listInitiatives } from "./portfolio";

const m1 = (keur: number | null | undefined) =>
  keur === null || keur === undefined ? "" : (keur / 1000).toFixed(1).replace(".", ",");
const pctCell = (x: number) => (x * 100).toFixed(1).replace(".", ",");
const x2 = (x: number) => x.toFixed(2).replace(".", ",");

function csv(header: string[], rows: (string | number)[][]): string {
  const cell = (v: string | number) => {
    const s = String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}

export const EXPORTS = {
  participations: {
    filename: "participations.csv",
    build: () => {
      const { portcos } = getFundOverview();
      return csv(
        ["Participation", "Secteur", "Statut", "Entrée", "Détention %", "Investi (M€)", "Valeur (M€)", "Distribué (M€)", "MOIC brut", "TRI brut %"],
        portcos.map((p) => [
          p.name,
          p.sector,
          p.status === "realized" ? "Cédée" : "En portefeuille",
          p.entryDate,
          pctCell(p.ownership),
          m1(p.invested),
          m1(p.value),
          m1(p.distributed),
          x2(p.moic),
          pctCell(p.irr),
        ]),
      );
    },
  },
  initiatives: {
    filename: "registre-initiatives.csv",
    build: () =>
      csv(
        [
          "ID", "Initiative", "Participation", "IA", "Stade", "Statut", "EBITDA cible (M€)", "Prévision (M€)",
          "Prouvé, validé DAF (M€)", "Écarté, piste d'audit (M€)", "Décision", "Décision signée", "Validé par", "Vigilance",
        ],
        listInitiatives().map((r) => [
          r.initiative.id,
          r.initiative.name,
          r.portcoName,
          r.initiative.is_ai ? "oui" : "non",
          STAGE_LABEL[r.initiative.stage],
          STATUS_LABEL[r.initiative.status],
          m1(r.initiative.ebitda_target_keur),
          m1(r.initiative.ebitda_forecast_keur),
          m1(r.proven),
          m1(r.quarantined),
          r.initiative.managerial_decision,
          r.initiative.decision_signed ? "oui" : "non",
          r.initiative.validated_by ?? "",
          [...r.alerts.map((a) => ALERT_LABEL[a]), ...r.evidence.issues.map((i) => EVIDENCE_LABEL[i])].join(" · "),
        ]),
      ),
  },
  journal: {
    filename: "journal-audit.csv",
    build: () =>
      csv(
        ["Date", "Auteur", "Action", "Initiative", "Participation", "Détail"],
        getAuditJournal().entries.map((e) => [
          e.entry.ts,
          e.entry.actor,
          e.entry.action,
          e.entry.entity_id,
          e.portcoName ?? "",
          e.entry.detail,
        ]),
      ),
  },
} as const;

export type ExportKind = keyof typeof EXPORTS;
