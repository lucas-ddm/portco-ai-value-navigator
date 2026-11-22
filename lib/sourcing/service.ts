// Orchestration du module Sourcing : import depuis les registres, scoring, lecture des fiches.
import { enrichWithHoldings, fetchBodacc, fetchCompany, fetchUniverse } from "./registre";
import { rankTargets, scoreCompany, universeSummary } from "./scoring";
import * as store from "./store";
import type { Company, Thesis } from "./types";

export const today = () => new Date().toISOString().slice(0, 10);

/** Début de la fenêtre BODACC : 5 ans avant la date de calcul. */
export function bodaccSince(asOf: string): string {
  return `${Number(asOf.slice(0, 4)) - 5}${asOf.slice(4, 10)}`;
}

/** Importe l'univers d'une thèse puis les annonces BODACC des entreprises trouvées. */
export async function refreshThesis(thesis: Thesis, maxCompanies = 250) {
  const found = await fetchUniverse(thesis, maxCompanies);
  const { totalResults, scanned } = found;
  const companies = await enrichWithHoldings(found.companies);
  store.saveUniverse(thesis.id, companies, totalResults);
  let bodaccOk = true;
  try {
    const sirens = companies.map((c) => c.siren);
    store.saveBodacc(sirens, await fetchBodacc(sirens, bodaccSince(today())));
  } catch {
    bodaccOk = false; // les scores restent calculables ; les alertes BODACC seront complétées sur la fiche
  }
  return { imported: companies.length, scanned, totalResults, bodaccOk };
}

export function scoredUniverse(thesis: Thesis, asOf = today()) {
  const companies = store.thesisCompanies(thesis.id);
  const events = store.bodaccFor(companies.map((c) => c.siren));
  const pipeline = store.pipelineFor(thesis.id);
  const rows = rankTargets(
    companies.map((c) => ({
      ...scoreCompany(c, thesis, events.get(c.siren) ?? [], asOf),
      company: c,
      pipeline: pipeline.get(c.siren) ?? null,
    })),
  );
  return { rows, summary: universeSummary(rows) };
}

const DAY_MS = 86_400_000;

/** Fiche d'une entreprise : rafraîchit le BODACC s'il date de plus de 7 jours. */
export async function loadTarget(siren: string): Promise<(Company & { fetchedAt: string }) | null> {
  let company = store.getCompany(siren);
  if (!company) {
    const fetched = await fetchCompany(siren);
    if (!fetched) return null;
    const [enriched] = await enrichWithHoldings([fetched]);
    store.saveCompany(enriched);
    company = store.getCompany(siren);
  }
  const checked = store.bodaccCheckedAt(siren);
  if (!checked || Date.now() - Date.parse(checked) > 7 * DAY_MS) {
    try {
      store.saveBodacc([siren], await fetchBodacc([siren], bodaccSince(today())));
    } catch {
      // registre momentanément injoignable : on affiche ce qui est en base
    }
  }
  return company;
}
