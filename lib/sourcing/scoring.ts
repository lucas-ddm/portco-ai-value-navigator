// Scoring des cibles : fonctions pures, déterministes, testées (tests/sourcing-scoring.test.ts).
// Aucun chiffre n'est produit par le LLM : la fiche cible rédigée par Claude
// reprend uniquement les valeurs calculées ici.
//
// Trois composantes notées de 0 à 100, puis une note globale pondérée :
// - Taille & rentabilité : position du CA dans la boîte d'achat, marge nette ;
// - Dynamique : croissance annuelle moyenne du CA (au moins deux exercices publiés) ;
// - Transmission : âge du dirigeant exécutif le plus âgé, ancienneté, actionnariat.
// Une composante sans donnée vaut null et sort de la moyenne (couverture < 100 %).
import { AUDITOR_ROLE, EFFECTIF_TRANCHES, EXECUTIVE_ROLE } from "./referentiels";
import type { BodaccEvent, Company, FinanceYear, Officer, Thesis } from "./types";

export const WEIGHTS = { taille: 0.3, dynamique: 0.3, transmission: 0.4 } as const;

/** Interpolation linéaire bornée : x0 -> 0, x1 -> 100 (x1 < x0 accepté). */
export function linearScore(x: number, x0: number, x1: number): number {
  const t = (x - x0) / (x1 - x0);
  return Math.round(Math.min(1, Math.max(0, t)) * 100);
}

export function executives(officers: Officer[]): Officer[] {
  return officers.filter((o) => o.role && EXECUTIVE_ROLE.test(o.role) && !AUDITOR_ROLE.test(o.role));
}

/** Dirigeant exécutif personne physique le plus âgé (année de naissance connue). */
export function seniorExecutive(officers: Officer[], asOfYear: number): (Officer & { age: number }) | null {
  const withAge = executives(officers)
    .filter((o) => o.kind === "physique" && o.birthYear)
    .map((o) => ({ ...o, age: asOfYear - (o.birthYear as number) }))
    .sort((a, b) => b.age - a.age);
  return withAge[0] ?? null;
}

export type Ownership = "dirigeant" | "holding" | "groupe" | "inconnu";

export const OWNERSHIP_LABEL: Record<Ownership, string> = {
  dirigeant: "Dirigée par une personne physique",
  holding: "Présidée par une holding",
  groupe: "Filiale de groupe",
  inconnu: "Non déterminé",
};

/**
 * Actionnariat probable, à partir des seules données publiques :
 * - groupe : catégorie INSEE GE, ou ETI alors que l'effectif est sous 250
 *   (la catégorie est alors celle du groupe d'appartenance) ;
 * - holding : un président ou gérant est une personne morale (holding familiale,
 *   managériale ou fonds : à qualifier) ;
 * - dirigeant : direction exécutive assurée par des personnes physiques.
 */
export function ownership(c: Pick<Company, "categorie" | "effectifTranche" | "officers">): Ownership {
  const maxStaff = c.effectifTranche ? EFFECTIF_TRANCHES[c.effectifTranche]?.max : undefined;
  if (c.categorie === "GE") return "groupe";
  if (c.categorie === "ETI" && maxStaff !== undefined && maxStaff !== null && maxStaff < 250) return "groupe";
  const execs = executives(c.officers);
  if (execs.some((o) => o.kind === "morale")) return "holding";
  if (execs.some((o) => o.kind === "physique")) return "dirigeant";
  return "inconnu";
}

/** Exercices avec CA publié, du plus ancien au plus récent. */
export function revenueSeries(finances: FinanceYear[]): { year: number; caKeur: number }[] {
  return finances
    .filter((f): f is FinanceYear & { caKeur: number } => f.caKeur !== null && f.caKeur > 0)
    .map((f) => ({ year: f.year, caKeur: f.caKeur }))
    .sort((a, b) => a.year - b.year);
}

export function latestFinance(finances: FinanceYear[]): FinanceYear | null {
  const sorted = [...finances].filter((f) => f.caKeur !== null).sort((a, b) => b.year - a.year);
  return sorted[0] ?? null;
}

/** Croissance annuelle moyenne du CA entre le premier et le dernier exercice publiés. */
export function revenueCagr(finances: FinanceYear[]): { cagr: number; fromYear: number; toYear: number } | null {
  const s = revenueSeries(finances);
  if (s.length < 2) return null;
  const first = s[0];
  const last = s[s.length - 1];
  const years = last.year - first.year;
  return { cagr: Math.pow(last.caKeur / first.caKeur, 1 / years) - 1, fromYear: first.year, toYear: last.year };
}

export function netMargin(f: FinanceYear | null): number | null {
  if (!f || f.caKeur === null || f.caKeur <= 0 || f.resultatNetKeur === null) return null;
  return f.resultatNetKeur / f.caKeur;
}

export function companyAgeYears(dateCreation: string | null, asOfYear: number): number | null {
  if (!dateCreation) return null;
  return asOfYear - Number(dateCreation.slice(0, 4));
}

/** Position du CA dans la boîte d'achat : 100 dedans, décroît à 0 à moitié du min ou au double du max. */
export function bandScore(caKeur: number, minKeur: number | null, maxKeur: number | null): number {
  if (minKeur !== null && caKeur < minKeur) return linearScore(caKeur, minKeur / 2, minKeur);
  if (maxKeur !== null && caKeur > maxKeur) return linearScore(caKeur, maxKeur * 2, maxKeur);
  return 100;
}

export type Flag = "procedure_collective" | "opposition_prospection" | "comptes_confidentiels" | "changement_direction" | "cession";

export const FLAG_LABEL: Record<Flag, string> = {
  procedure_collective: "Procédure collective (5 ans)",
  opposition_prospection: "Opposée à la prospection",
  comptes_confidentiels: "Comptes confidentiels",
  changement_direction: "Direction modifiée (24 mois)",
  cession: "Cession de fonds (5 ans)",
};

function monthsBetween(isoDate: string, asOf: string): number {
  const [y1, m1] = isoDate.split("-").map(Number);
  const [y2, m2] = asOf.split("-").map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

export function flags(c: Company, events: BodaccEvent[], asOf: string): Flag[] {
  const out: Flag[] = [];
  const within = (e: BodaccEvent, months: number) => monthsBetween(e.date, asOf) <= months;
  if (events.some((e) => e.family === "collective" && within(e, 60))) out.push("procedure_collective");
  if (c.oppositionProspection) out.push("opposition_prospection");
  const lastDeposit = events.filter((e) => e.family === "dpc").sort((a, b) => b.date.localeCompare(a.date))[0];
  if (lastDeposit?.confidential) out.push("comptes_confidentiels");
  if (events.some((e) => e.family === "modification" && within(e, 24) && /administration|dirigeant|g[ée]rant|pr[ée]sident/i.test(e.detail ?? "")))
    out.push("changement_direction");
  if (events.some((e) => e.family === "vente" && within(e, 60))) out.push("cession");
  return out;
}

export type ScoreBreakdown = {
  taille: number | null;
  dynamique: number | null;
  transmission: number | null;
  global: number | null;
  /** Part des pondérations effectivement couverte par des données (0 à 1). */
  coverage: number;
  excluded: boolean;
};

export type TargetFacts = {
  latestYear: number | null;
  caKeur: number | null;
  resultatNetKeur: number | null;
  netMargin: number | null;
  cagr: number | null;
  cagrFromYear: number | null;
  cagrToYear: number | null;
  seniorExecutive: { name: string; role: string | null; age: number } | null;
  companyAge: number | null;
  ownership: Ownership;
  holdingSiren: string | null;
};

export type ScoredCompany = { siren: string; facts: TargetFacts; scores: ScoreBreakdown; flags: Flag[] };

export function targetFacts(c: Company, asOfYear: number): TargetFacts {
  const latest = latestFinance(c.finances);
  const growth = revenueCagr(c.finances);
  const senior = seniorExecutive(c.officers, asOfYear);
  const holding = executives(c.officers).find((o) => o.kind === "morale");
  return {
    latestYear: latest?.year ?? null,
    caKeur: latest?.caKeur ?? null,
    resultatNetKeur: latest?.resultatNetKeur ?? null,
    netMargin: netMargin(latest),
    cagr: growth?.cagr ?? null,
    cagrFromYear: growth?.fromYear ?? null,
    cagrToYear: growth?.toYear ?? null,
    seniorExecutive: senior ? { name: senior.name, role: senior.role, age: senior.age } : null,
    companyAge: companyAgeYears(c.dateCreation, asOfYear),
    ownership: ownership(c),
    holdingSiren: holding?.siren ?? null,
  };
}

const OWNERSHIP_SCORE: Record<Ownership, number> = { dirigeant: 100, holding: 60, inconnu: 50, groupe: 10 };

export function computeScores(facts: TargetFacts, thesis: Pick<Thesis, "caMinKeur" | "caMaxKeur">, fl: Flag[]): ScoreBreakdown {
  let taille: number | null = null;
  if (facts.caKeur !== null) {
    const band = bandScore(facts.caKeur, thesis.caMinKeur, thesis.caMaxKeur);
    taille = facts.netMargin === null ? band : Math.round(0.6 * band + 0.4 * linearScore(facts.netMargin, 0, 0.1));
  }

  // -5 %/an -> 0 ; +20 %/an -> 100.
  const dynamique = facts.cagr === null ? null : linearScore(facts.cagr, -0.05, 0.2);

  // Âge : 50 ans -> 0 ; 68 ans -> 100. Ancienneté : 10 ans -> 0 ; 30 ans -> 100.
  const seniority = facts.companyAge === null ? null : linearScore(facts.companyAge, 10, 30);
  const own = OWNERSHIP_SCORE[facts.ownership];
  let transmission: number;
  if (facts.seniorExecutive) {
    const age = linearScore(facts.seniorExecutive.age, 50, 68);
    transmission = seniority === null ? Math.round(0.75 * age + 0.25 * own) : Math.round(0.6 * age + 0.2 * seniority + 0.2 * own);
  } else {
    transmission = seniority === null ? own : Math.round(0.5 * seniority + 0.5 * own);
  }

  const parts: [number | null, number][] = [
    [taille, WEIGHTS.taille],
    [dynamique, WEIGHTS.dynamique],
    [transmission, WEIGHTS.transmission],
  ];
  const covered = parts.filter((p): p is [number, number] => p[0] !== null);
  const coverage = covered.reduce((s, [, w]) => s + w, 0);
  const excluded = fl.includes("procedure_collective");
  const global = excluded ? 0 : Math.round(covered.reduce((s, [v, w]) => s + v * w, 0) / coverage);
  return { taille, dynamique, transmission, global, coverage: Math.round(coverage * 100) / 100, excluded };
}

export function scoreCompany(c: Company, thesis: Thesis, events: BodaccEvent[], asOf: string): ScoredCompany {
  const facts = targetFacts(c, Number(asOf.slice(0, 4)));
  const fl = flags(c, events, asOf);
  return { siren: c.siren, facts, scores: computeScores(facts, thesis, fl), flags: fl };
}

/** Classement : exclues en fin de liste, puis note globale décroissante, puis CA. */
export function rankTargets<T extends ScoredCompany>(rows: T[]): T[] {
  return [...rows].sort(
    (a, b) =>
      Number(a.scores.excluded) - Number(b.scores.excluded) ||
      (b.scores.global ?? -1) - (a.scores.global ?? -1) ||
      (b.facts.caKeur ?? 0) - (a.facts.caKeur ?? 0),
  );
}

/** Synthèse de l'univers d'une thèse (comptes, couverture des données). */
export function universeSummary(rows: ScoredCompany[]) {
  const n = rows.length;
  const count = (pred: (r: ScoredCompany) => boolean) => rows.filter(pred).length;
  return {
    companies: n,
    withRevenue: count((r) => r.facts.caKeur !== null),
    withGrowth: count((r) => r.facts.cagr !== null),
    successionCandidates: count((r) => (r.facts.seniorExecutive?.age ?? 0) >= 60 && r.facts.ownership !== "groupe"),
    excluded: count((r) => r.scores.excluded),
    priority: count((r) => !r.scores.excluded && (r.scores.global ?? 0) >= 70),
  };
}
