// Base SQLite du module Sourcing (séparée de la base du fonds).
// data/sourcing.db en local, /tmp/sourcing.db sur Vercel ; SOURCING_DB_PATH pour les tests.
// Les données d'entreprises viennent des registres publics (lib/sourcing/registre.ts) ;
// l'historique de CA se constitue au fil des rafraîchissements (finance_history).
import Database from "better-sqlite3";
import path from "node:path";
import type { BodaccEvent, Brief, Company, FinanceYear, PipelineStatus, Thesis, ThesisInput } from "./types";

export const SOURCING_DB_PATH =
  process.env.SOURCING_DB_PATH ??
  (process.env.VERCEL ? path.join("/tmp", "sourcing.db") : path.join(process.cwd(), "data", "sourcing.db"));

const SCHEMA = `
CREATE TABLE IF NOT EXISTS theses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  rationale TEXT NOT NULL DEFAULT '',
  naf_codes TEXT NOT NULL,
  effectif_tranches TEXT NOT NULL,
  regions TEXT NOT NULL,
  ca_min_keur REAL,
  ca_max_keur REAL,
  created_at TEXT NOT NULL,
  refreshed_at TEXT,
  total_results INTEGER
);
CREATE TABLE IF NOT EXISTS companies (
  siren TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS finance_history (
  siren TEXT NOT NULL,
  year INTEGER NOT NULL,
  ca_keur REAL,
  resultat_net_keur REAL,
  seen_at TEXT NOT NULL,
  PRIMARY KEY (siren, year)
);
CREATE TABLE IF NOT EXISTS thesis_companies (
  thesis_id INTEGER NOT NULL,
  siren TEXT NOT NULL,
  PRIMARY KEY (thesis_id, siren)
);
CREATE TABLE IF NOT EXISTS bodacc_events (
  siren TEXT NOT NULL,
  date TEXT NOT NULL,
  family TEXT NOT NULL,
  label TEXT NOT NULL,
  detail TEXT,
  confidential INTEGER NOT NULL DEFAULT 0,
  UNIQUE (siren, date, family, detail)
);
CREATE TABLE IF NOT EXISTS bodacc_checked (
  siren TEXT PRIMARY KEY,
  checked_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS pipeline (
  thesis_id INTEGER NOT NULL,
  siren TEXT NOT NULL,
  status TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  PRIMARY KEY (thesis_id, siren)
);
CREATE TABLE IF NOT EXISTS briefs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  siren TEXT NOT NULL,
  thesis_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  mode TEXT NOT NULL,
  created_at TEXT NOT NULL,
  created_by TEXT NOT NULL
);
`;

/** Thèse d'exemple créée avec une base vide (aucune entreprise : à importer). */
const EXAMPLE_THESIS: ThesisInput = {
  name: "Maintenance industrielle — Auvergne-Rhône-Alpes",
  rationale:
    "Plateforme de build-up dans la maintenance et l'inspection d'équipements industriels : marché fragmenté, revenus récurrents, nombreux dirigeants fondateurs proches de la transmission.",
  nafCodes: ["33.12Z", "33.14Z", "71.20B"],
  effectifTranches: ["12", "21", "22", "31"],
  regions: ["84"],
  caMinKeur: 5000,
  caMaxKeur: 50000,
};

let initialized = false;

function open(): Database.Database {
  const db = new Database(SOURCING_DB_PATH);
  db.pragma("journal_mode = WAL");
  if (!initialized) {
    db.exec(SCHEMA);
    const n = (db.prepare("SELECT COUNT(*) AS n FROM theses").get() as { n: number }).n;
    if (n === 0) insertThesis(db, EXAMPLE_THESIS, new Date().toISOString());
    initialized = true;
  }
  return db;
}

function withDb<T>(fn: (db: Database.Database) => T): T {
  const db = open();
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

// --- Thèses ---------------------------------------------------------------

type ThesisRow = {
  id: number;
  name: string;
  rationale: string;
  naf_codes: string;
  effectif_tranches: string;
  regions: string;
  ca_min_keur: number | null;
  ca_max_keur: number | null;
  created_at: string;
  refreshed_at: string | null;
  total_results: number | null;
};

function toThesis(r: ThesisRow): Thesis & { totalResults: number | null } {
  return {
    id: r.id,
    name: r.name,
    rationale: r.rationale,
    nafCodes: JSON.parse(r.naf_codes),
    effectifTranches: JSON.parse(r.effectif_tranches),
    regions: JSON.parse(r.regions),
    caMinKeur: r.ca_min_keur,
    caMaxKeur: r.ca_max_keur,
    createdAt: r.created_at,
    refreshedAt: r.refreshed_at,
    totalResults: r.total_results,
  };
}

function insertThesis(db: Database.Database, t: ThesisInput, now: string): number {
  const res = db
    .prepare(
      `INSERT INTO theses (name, rationale, naf_codes, effectif_tranches, regions, ca_min_keur, ca_max_keur, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(t.name, t.rationale, JSON.stringify(t.nafCodes), JSON.stringify(t.effectifTranches), JSON.stringify(t.regions), t.caMinKeur, t.caMaxKeur, now);
  return Number(res.lastInsertRowid);
}

export function createThesis(t: ThesisInput): number {
  return withDb((db) => insertThesis(db, t, new Date().toISOString()));
}

export function deleteThesis(id: number): void {
  withDb((db) =>
    db.transaction(() => {
      for (const table of ["thesis_companies", "pipeline", "briefs"]) db.prepare(`DELETE FROM ${table} WHERE thesis_id = ?`).run(id);
      db.prepare("DELETE FROM theses WHERE id = ?").run(id);
    })(),
  );
}

export function listTheses() {
  return withDb((db) => {
    const rows = db.prepare("SELECT * FROM theses ORDER BY id").all() as ThesisRow[];
    const counts = new Map(
      (db.prepare("SELECT thesis_id, COUNT(*) AS n FROM thesis_companies GROUP BY thesis_id").all() as { thesis_id: number; n: number }[]).map(
        (r) => [r.thesis_id, r.n],
      ),
    );
    return rows.map((r) => ({ ...toThesis(r), companies: counts.get(r.id) ?? 0 }));
  });
}

export function getThesis(id: number) {
  return withDb((db) => {
    const r = db.prepare("SELECT * FROM theses WHERE id = ?").get(id) as ThesisRow | undefined;
    return r ? toThesis(r) : null;
  });
}

// --- Entreprises -----------------------------------------------------------

/** Enregistre l'univers d'une thèse (remplace la liste, garde l'historique financier). */
export function saveUniverse(thesisId: number, companies: Company[], totalResults: number, now = new Date().toISOString()) {
  withDb((db) =>
    db.transaction(() => {
      const upCompany = db.prepare("INSERT OR REPLACE INTO companies (siren, data, fetched_at) VALUES (?, ?, ?)");
      const upFinance = db.prepare(
        `INSERT INTO finance_history (siren, year, ca_keur, resultat_net_keur, seen_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (siren, year) DO UPDATE SET ca_keur = excluded.ca_keur, resultat_net_keur = excluded.resultat_net_keur, seen_at = excluded.seen_at`,
      );
      const link = db.prepare("INSERT OR IGNORE INTO thesis_companies (thesis_id, siren) VALUES (?, ?)");
      db.prepare("DELETE FROM thesis_companies WHERE thesis_id = ?").run(thesisId);
      for (const c of companies) {
        upCompany.run(c.siren, JSON.stringify(c), now);
        for (const f of c.finances) upFinance.run(c.siren, f.year, f.caKeur, f.resultatNetKeur, now);
        link.run(thesisId, c.siren);
      }
      db.prepare("UPDATE theses SET refreshed_at = ?, total_results = ? WHERE id = ?").run(now, totalResults, thesisId);
    })(),
  );
}

export function saveCompany(c: Company, now = new Date().toISOString()) {
  withDb((db) => {
    db.prepare("INSERT OR REPLACE INTO companies (siren, data, fetched_at) VALUES (?, ?, ?)").run(c.siren, JSON.stringify(c), now);
    const up = db.prepare(
      `INSERT INTO finance_history (siren, year, ca_keur, resultat_net_keur, seen_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (siren, year) DO UPDATE SET ca_keur = excluded.ca_keur, resultat_net_keur = excluded.resultat_net_keur, seen_at = excluded.seen_at`,
    );
    for (const f of c.finances) up.run(c.siren, f.year, f.caKeur, f.resultatNetKeur, now);
  });
}

type FinanceRow = { siren: string; year: number; ca_keur: number | null; resultat_net_keur: number | null };

/** Entreprise enrichie de tout l'historique financier accumulé. */
function hydrate(data: string, history: FinanceRow[]): Company {
  const c = JSON.parse(data) as Company;
  const byYear = new Map<number, FinanceYear>(c.finances.map((f) => [f.year, f]));
  for (const h of history) if (!byYear.has(h.year)) byYear.set(h.year, { year: h.year, caKeur: h.ca_keur, resultatNetKeur: h.resultat_net_keur });
  return { ...c, finances: [...byYear.values()].sort((a, b) => a.year - b.year) };
}

export function thesisCompanies(thesisId: number): Company[] {
  return withDb((db) => {
    const rows = db
      .prepare("SELECT c.siren, c.data FROM thesis_companies t JOIN companies c ON c.siren = t.siren WHERE t.thesis_id = ?")
      .all(thesisId) as { siren: string; data: string }[];
    const hist = db
      .prepare("SELECT h.* FROM finance_history h JOIN thesis_companies t ON t.siren = h.siren WHERE t.thesis_id = ?")
      .all(thesisId) as FinanceRow[];
    const bySiren = Map.groupBy(hist, (h) => h.siren);
    return rows.map((r) => hydrate(r.data, bySiren.get(r.siren) ?? []));
  });
}

export function getCompany(siren: string): (Company & { fetchedAt: string }) | null {
  return withDb((db) => {
    const r = db.prepare("SELECT data, fetched_at FROM companies WHERE siren = ?").get(siren) as { data: string; fetched_at: string } | undefined;
    if (!r) return null;
    const hist = db.prepare("SELECT * FROM finance_history WHERE siren = ?").all(siren) as FinanceRow[];
    return { ...hydrate(r.data, hist), fetchedAt: r.fetched_at };
  });
}

/** Thèses dont l'univers contient l'entreprise. */
export function thesesOf(siren: string): number[] {
  return withDb((db) =>
    (db.prepare("SELECT thesis_id FROM thesis_companies WHERE siren = ?").all(siren) as { thesis_id: number }[]).map((r) => r.thesis_id),
  );
}

export function linkCompany(thesisId: number, siren: string) {
  withDb((db) => db.prepare("INSERT OR IGNORE INTO thesis_companies (thesis_id, siren) VALUES (?, ?)").run(thesisId, siren));
}

// --- BODACC ------------------------------------------------------------------

export function saveBodacc(sirens: string[], events: BodaccEvent[], now = new Date().toISOString()) {
  withDb((db) =>
    db.transaction(() => {
      const ins = db.prepare(
        "INSERT OR IGNORE INTO bodacc_events (siren, date, family, label, detail, confidential) VALUES (?, ?, ?, ?, ?, ?)",
      );
      for (const e of events) ins.run(e.siren, e.date, e.family, e.label, e.detail, e.confidential ? 1 : 0);
      const chk = db.prepare("INSERT OR REPLACE INTO bodacc_checked (siren, checked_at) VALUES (?, ?)");
      for (const s of sirens) chk.run(s, now);
    })(),
  );
}

type BodaccRow = { siren: string; date: string; family: string; label: string; detail: string | null; confidential: number };
const toEvent = (r: BodaccRow): BodaccEvent => ({ ...r, confidential: r.confidential === 1 });

export function bodaccFor(sirens: string[]): Map<string, BodaccEvent[]> {
  if (!sirens.length) return new Map();
  return withDb((db) => {
    const rows = db
      .prepare(`SELECT * FROM bodacc_events WHERE siren IN (SELECT value FROM json_each(?)) ORDER BY date DESC`)
      .all(JSON.stringify(sirens)) as BodaccRow[];
    return Map.groupBy(rows.map(toEvent), (e) => e.siren);
  });
}

export function bodaccCheckedAt(siren: string): string | null {
  return withDb((db) => (db.prepare("SELECT checked_at FROM bodacc_checked WHERE siren = ?").get(siren) as { checked_at: string } | undefined)?.checked_at ?? null);
}

// --- Suivi des cibles -------------------------------------------------------

export type PipelineEntry = { thesisId: number; siren: string; status: PipelineStatus; note: string; updatedAt: string; updatedBy: string };

export function pipelineFor(thesisId: number): Map<string, PipelineEntry> {
  return withDb((db) => {
    const rows = db.prepare("SELECT * FROM pipeline WHERE thesis_id = ?").all(thesisId) as {
      thesis_id: number;
      siren: string;
      status: PipelineStatus;
      note: string;
      updated_at: string;
      updated_by: string;
    }[];
    return new Map(
      rows.map((r) => [r.siren, { thesisId: r.thesis_id, siren: r.siren, status: r.status, note: r.note, updatedAt: r.updated_at, updatedBy: r.updated_by }]),
    );
  });
}

export function setPipeline(thesisId: number, siren: string, status: PipelineStatus, note: string, actor: string) {
  withDb((db) =>
    db
      .prepare(
        `INSERT INTO pipeline (thesis_id, siren, status, note, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (thesis_id, siren) DO UPDATE SET status = excluded.status, note = excluded.note, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
      )
      .run(thesisId, siren, status, note, new Date().toISOString(), actor),
  );
}

// --- Fiches et lettres -----------------------------------------------------------

export function saveBrief(b: Omit<Brief, "createdAt">, actor: string): Brief {
  const createdAt = new Date().toISOString();
  withDb((db) =>
    db
      .prepare("INSERT INTO briefs (siren, thesis_id, kind, text, mode, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(b.siren, b.thesisId, b.kind, b.text, b.mode, createdAt, actor),
  );
  return { ...b, createdAt };
}

export function latestBriefs(siren: string, thesisId: number): { fiche: Brief | null; lettre: Brief | null } {
  return withDb((db) => {
    const get = (kind: string) => {
      const r = db
        .prepare("SELECT siren, thesis_id, kind, text, mode, created_at FROM briefs WHERE siren = ? AND thesis_id = ? AND kind = ? ORDER BY id DESC LIMIT 1")
        .get(siren, thesisId, kind) as { siren: string; thesis_id: number; kind: Brief["kind"]; text: string; mode: Brief["mode"]; created_at: string } | undefined;
      return r ? { siren: r.siren, thesisId: r.thesis_id, kind: r.kind, text: r.text, mode: r.mode, createdAt: r.created_at } : null;
    };
    return { fiche: get("fiche"), lettre: get("lettre") };
  });
}
