// Import des reportings mensuels (CSV). Fonctions pures : lecture du fichier,
// contrôles qualité, comparaison avec la base. Aucune écriture ici.
// Montants en k€ ; l'effectif en nombre de personnes.
import { ebitdaIdentityGap, varianceVsBudget } from "./metrics";
import type { FinancialRow } from "./types";

/** Colonnes du fichier -> métrique de la table financials. */
export const REPORTING_COLUMNS = [
  { column: "chiffre_affaires", metric: "revenue", label: "Chiffre d'affaires" },
  { column: "marge_brute", metric: "gross_margin", label: "Marge brute" },
  { column: "opex", metric: "opex", label: "Opex" },
  { column: "ebitda", metric: "ebitda", label: "EBITDA" },
  { column: "capex", metric: "capex", label: "Capex" },
  { column: "dette_nette", metric: "net_debt", label: "Dette nette" },
  { column: "effectif", metric: "headcount", label: "Effectif" },
] as const;

const VERSIONS: Record<string, FinancialRow["version"]> = {
  reel: "actual",
  réel: "actual",
  actual: "actual",
  budget: "budget",
  bp: "bp",
};

/** Métriques obligatoires par version (le budget et le BP ne suivent que CA et EBITDA). */
const REQUIRED: Record<FinancialRow["version"], string[]> = {
  actual: ["revenue", "gross_margin", "opex", "ebitda"],
  budget: ["revenue", "ebitda"],
  bp: ["revenue", "ebitda"],
};

export const EBITDA_IDENTITY_TOLERANCE_KEUR = 0.5;
export const BUDGET_VARIANCE_ALERT = 0.1;

export type ReportingIssue = { level: "error" | "warning"; line: number | null; message: string };

export type ReportingPreview = {
  portcoId: string;
  rows: FinancialRow[]; // lignes normalisées à écrire
  periods: string[];
  created: number; // valeurs nouvelles
  updated: { period: string; version: string; metric: string; before: number; after: number }[];
  unchanged: number;
  issues: ReportingIssue[];
  canImport: boolean;
};

// ------------------------------------------------------------------- Lecture

/** Découpe une ligne CSV (guillemets gérés). */
function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === sep && !quoted) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

/** Nombre au format français ou anglais : « 1 234,5 », « 1234.5 ». Vide -> null. */
export function parseNumber(raw: string, sep: string): number | null | "invalid" {
  let s = raw.replace(/[\s  ]/g, "");
  if (s === "" || s === "-") return null;
  if (sep === ";") s = s.replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : "invalid";
}

export type ParsedReporting = {
  rows: { line: number; period: string; version: FinancialRow["version"]; values: Record<string, number | null> }[];
  issues: ReportingIssue[];
};

export function parseReportingCsv(text: string): ParsedReporting {
  const issues: ReportingIssue[] = [];
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const headerIdx = lines.findIndex((l) => l.trim() !== "");
  if (headerIdx < 0) return { rows: [], issues: [{ level: "error", line: null, message: "Fichier vide." }] };
  const sep = (lines[headerIdx].match(/;/g)?.length ?? 0) >= (lines[headerIdx].match(/,/g)?.length ?? 0) ? ";" : ",";
  const header = splitLine(lines[headerIdx], sep).map((h) =>
    h
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z_]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, ""),
  );
  const col = (name: string) => header.indexOf(name);
  for (const required of ["periode", "version", "chiffre_affaires", "ebitda"]) {
    if (col(required) < 0) issues.push({ level: "error", line: headerIdx + 1, message: `Colonne manquante : « ${required} ».` });
  }
  if (issues.length) return { rows: [], issues };

  const rows: ParsedReporting["rows"] = [];
  for (let i = headerIdx + 1; i < lines.length; i++) {
    if (lines[i].trim() === "") continue;
    const line = i + 1;
    const cells = splitLine(lines[i], sep);
    const period = cells[col("periode")] ?? "";
    const versionRaw = (cells[col("version")] ?? "").toLowerCase();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
      issues.push({ level: "error", line, message: `Période invalide « ${period} » (format attendu AAAA-MM).` });
      continue;
    }
    const version = VERSIONS[versionRaw];
    if (!version) {
      issues.push({ level: "error", line, message: `Version inconnue « ${versionRaw} » (reel, budget ou bp).` });
      continue;
    }
    const values: Record<string, number | null> = {};
    for (const c of REPORTING_COLUMNS) {
      const idx = col(c.column);
      if (idx < 0) {
        values[c.metric] = null;
        continue;
      }
      const v = parseNumber(cells[idx] ?? "", sep);
      if (v === "invalid") {
        issues.push({ level: "error", line, message: `${c.label} : valeur non numérique « ${cells[idx]} ».` });
        values[c.metric] = null;
      } else values[c.metric] = v;
    }
    rows.push({ line, period, version, values });
  }
  if (!rows.length && !issues.length) issues.push({ level: "error", line: null, message: "Aucune ligne de données." });
  return { rows, issues };
}

// ------------------------------------------------------------------ Contrôles

function nextPeriod(p: string): string {
  const [y, m] = p.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

/**
 * Contrôle un reporting avant import et calcule ce qui changerait en base.
 * `today` (AAAA-MM) borne les périodes réelles : pas de réel dans le futur.
 */
export function previewReporting(
  portcoId: string,
  parsed: ParsedReporting,
  existing: FinancialRow[],
  opts: { today: string; realized: boolean },
): ReportingPreview {
  const issues = [...parsed.issues];
  if (opts.realized) issues.push({ level: "error", line: null, message: "Participation cédée : plus d'import de reporting." });

  const seen = new Set<string>();
  const rows: FinancialRow[] = [];
  for (const r of parsed.rows) {
    const key = `${r.period}|${r.version}`;
    if (seen.has(key)) {
      issues.push({ level: "error", line: r.line, message: `Doublon : ${r.period} (${r.version}) apparaît deux fois.` });
      continue;
    }
    seen.add(key);
    if (r.version === "actual" && r.period > opts.today)
      issues.push({ level: "error", line: r.line, message: `Réel daté dans le futur (${r.period}).` });
    for (const m of REQUIRED[r.version]) {
      if (r.values[m] === null) {
        const label = REPORTING_COLUMNS.find((c) => c.metric === m)!.label;
        issues.push({ level: "error", line: r.line, message: `${label} manquant pour ${r.period} (${r.version}).` });
      }
    }
    const v = r.values;
    if (r.version === "actual" && v.gross_margin !== null && v.opex !== null && v.ebitda !== null) {
      const gap = ebitdaIdentityGap(v.gross_margin, v.opex, v.ebitda);
      if (Math.abs(gap) > EBITDA_IDENTITY_TOLERANCE_KEUR)
        issues.push({
          level: "warning",
          line: r.line,
          message: `${r.period} : EBITDA ≠ marge brute − opex (écart ${gap.toFixed(1)} k€).`,
        });
    }
    if (v.revenue !== null && v.revenue <= 0) issues.push({ level: "warning", line: r.line, message: `${r.period} : chiffre d'affaires nul ou négatif.` });
    if (v.revenue !== null && v.gross_margin !== null && v.gross_margin > v.revenue)
      issues.push({ level: "warning", line: r.line, message: `${r.period} : marge brute supérieure au chiffre d'affaires.` });
    for (const c of REPORTING_COLUMNS) {
      const value = v[c.metric];
      if (value !== null) rows.push({ portco_id: portcoId, period: r.period, version: r.version, metric: c.metric, value });
    }
  }

  // Mois manquants entre le dernier réel connu et les réels importés.
  const actualPeriods = [...new Set(rows.filter((r) => r.version === "actual").map((r) => r.period))].sort();
  const known = existing.filter((f) => f.version === "actual").map((f) => f.period).sort();
  const lastKnown = known[known.length - 1];
  if (actualPeriods.length && lastKnown) {
    const all = new Set([...known, ...actualPeriods]);
    const missing: string[] = [];
    for (let p = nextPeriod(lastKnown); p < actualPeriods[actualPeriods.length - 1]; p = nextPeriod(p)) {
      if (!all.has(p)) missing.push(p);
    }
    if (missing.length) issues.push({ level: "warning", line: null, message: `Mois sans réel : ${missing.join(", ")}.` });
  }

  // Réel vs budget (EBITDA) quand le budget existe (fichier ou base).
  const value = (period: string, version: string, metric: string) =>
    rows.find((r) => r.period === period && r.version === version && r.metric === metric)?.value ??
    existing.find((r) => r.period === period && r.version === version && r.metric === metric)?.value ??
    null;
  for (const p of actualPeriods) {
    const actual = value(p, "actual", "ebitda");
    const budget = value(p, "budget", "ebitda");
    const variance = actual !== null && budget !== null ? varianceVsBudget(actual, budget) : null;
    if (variance !== null) {
      if (Math.abs(variance) > BUDGET_VARIANCE_ALERT)
        issues.push({
          level: "warning",
          line: null,
          message: `${p} : EBITDA réel ${variance > 0 ? "au-dessus" : "en dessous"} du budget de ${Math.abs(variance * 100).toFixed(0)} %.`,
        });
    }
  }

  // Ce qui change en base.
  let created = 0;
  let unchanged = 0;
  const updated: ReportingPreview["updated"] = [];
  for (const r of rows) {
    const before = existing.find((e) => e.period === r.period && e.version === r.version && e.metric === r.metric);
    if (!before) created++;
    else if (Math.abs(before.value - r.value) < 1e-9) unchanged++;
    else updated.push({ period: r.period, version: r.version, metric: r.metric, before: before.value, after: r.value });
  }

  return {
    portcoId,
    rows,
    periods: [...new Set(rows.map((r) => r.period))].sort(),
    created,
    updated,
    unchanged,
    issues,
    canImport: rows.length > 0 && !issues.some((i) => i.level === "error"),
  };
}

/** Modèle de fichier : les 3 derniers mois de réel de la participation, à compléter. */
export function reportingTemplate(existing: FinancialRow[]): string {
  const header = ["periode", "version", ...REPORTING_COLUMNS.map((c) => c.column)];
  const periods = [...new Set(existing.filter((f) => f.version === "actual").map((f) => f.period))].sort().slice(-3);
  const fmt = (n: number | undefined) => (n === undefined ? "" : String(n).replace(".", ","));
  const lines = periods.map((p) => [
    p,
    "reel",
    ...REPORTING_COLUMNS.map((c) => fmt(existing.find((f) => f.period === p && f.version === "actual" && f.metric === c.metric)?.value)),
  ]);
  const next = periods.length ? nextPeriod(periods[periods.length - 1]) : "";
  if (next) lines.push([next, "reel", ...REPORTING_COLUMNS.map(() => "")]);
  return "﻿" + [header, ...lines].map((l) => l.join(";")).join("\r\n") + "\r\n";
}
