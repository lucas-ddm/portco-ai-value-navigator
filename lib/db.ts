// Accès en lecture seule à data/horizon_iii.db. Aucun calcul ici : on charge
// les tables telles quelles, les calculs vivent dans lib/metrics.ts.
import Database from "better-sqlite3";
import path from "node:path";
import type { Dataset } from "./types";

const DB_PATH = process.env.NAVIGATOR_DB_PATH ?? path.join(process.cwd(), "data", "horizon_iii.db");

let cached: Dataset | null = null;

export function loadDataset(dbPath: string = DB_PATH): Dataset {
  if (cached && dbPath === DB_PATH) return cached;
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  try {
    const all = <T>(sql: string) => db.prepare(sql).all() as T[];
    const data: Dataset = {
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
    if (dbPath === DB_PATH) cached = data;
    return data;
  } finally {
    db.close();
  }
}
