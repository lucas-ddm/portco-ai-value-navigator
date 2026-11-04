// Accès à la base SQLite. Aucun calcul ici : on charge les tables telles quelles,
// les calculs vivent dans lib/metrics.ts.
//
// Deux bases :
// - data/horizon_iii.db : référence, jamais modifiée (tests, checks_output.txt) ;
// - base de travail : copie de la référence, modifiée par la saisie dans l'app.
//   data/navigator.db en local, /tmp/navigator.db sur Vercel (seul dossier inscriptible).
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import type { Dataset } from "./types";

export const REFERENCE_DB_PATH = path.join(process.cwd(), "data", "horizon_iii.db");

export const WORK_DB_PATH =
  process.env.NAVIGATOR_DB_PATH ??
  (process.env.VERCEL ? path.join("/tmp", "navigator.db") : path.join(process.cwd(), "data", "navigator.db"));

/** Crée la base de travail à partir de la référence si elle n'existe pas encore. */
export function ensureWorkDb(): string {
  if (!fs.existsSync(WORK_DB_PATH)) fs.copyFileSync(REFERENCE_DB_PATH, WORK_DB_PATH);
  return WORK_DB_PATH;
}

/** Remet la base de travail dans l'état de la référence (données de démonstration). */
export function resetWorkDb(): void {
  fs.copyFileSync(REFERENCE_DB_PATH, WORK_DB_PATH);
  cache.delete(WORK_DB_PATH);
}

/** Ouvre la base de travail en écriture pour une transaction courte. */
export function withWorkDb<T>(fn: (db: Database.Database) => T): T {
  const db = new Database(ensureWorkDb(), { fileMustExist: true });
  try {
    return db.transaction(() => fn(db))();
  } finally {
    db.close();
    cache.delete(WORK_DB_PATH);
  }
}

const cache = new Map<string, { mtimeMs: number; data: Dataset }>();

function readAll(dbPath: string): Dataset {
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  try {
    const all = <T>(sql: string) => db.prepare(sql).all() as T[];
    return {
      fund: all<Dataset["fund"]>("SELECT * FROM fund")[0],
      portcos: all("SELECT * FROM portcos"),
      deals: all("SELECT * FROM deals"),
      addOns: all("SELECT * FROM add_ons ORDER BY close_date"),
      financials: all("SELECT * FROM financials ORDER BY period"),
      cashflows: all("SELECT * FROM fund_cashflows ORDER BY date, id"),
      valuations: all("SELECT * FROM valuations"),
      initiatives: all("SELECT * FROM initiatives ORDER BY id"),
      aiInitiatives: all("SELECT * FROM ai_initiatives ORDER BY initiative_id"),
      initiativeKpis: all("SELECT * FROM initiative_kpis ORDER BY period"),
      auditLog: all("SELECT * FROM audit_log ORDER BY ts, id"),
    };
  } finally {
    db.close();
  }
}

/** Charge toutes les tables. Sans argument : la base de travail. */
export function loadDataset(dbPath?: string): Dataset {
  const target = dbPath ?? ensureWorkDb();
  const mtimeMs = fs.statSync(target).mtimeMs;
  const hit = cache.get(target);
  if (hit && hit.mtimeMs === mtimeMs) return hit.data;
  const data = readAll(target);
  cache.set(target, { mtimeMs, data });
  return data;
}
