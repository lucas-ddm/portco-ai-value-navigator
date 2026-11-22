// Clients des registres publics français et normalisation de leurs réponses.
// - API Recherche d'entreprises (DINUM, sans clé) : Sirene + RNE + comptes publiés ;
//   https://recherche-entreprises.api.gouv.fr — limite : 7 requêtes/s, 25 résultats/page.
// - BODACC (DILA, open data) : procédures collectives, cessions, modifications, dépôts de comptes.
// Montants convertis en k€ à l'entrée.
import { EnvHttpProxyAgent, fetch as undiciFetch } from "undici";
import type { BodaccEvent, Company, FinanceYear, Officer, Thesis } from "./types";

// Derrière un proxy d'entreprise (HTTPS_PROXY), le fetch de Next ignore les variables
// de proxy : on passe alors par undici avec un agent qui les lit.
const proxyAgent = process.env.HTTPS_PROXY || process.env.https_proxy ? new EnvHttpProxyAgent() : null;
const request = (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) =>
  proxyAgent ? undiciFetch(url, { ...init, dispatcher: proxyAgent }) : fetch(url, { ...init, cache: "no-store" });

const SEARCH_URL = "https://recherche-entreprises.api.gouv.fr/search";
const BODACC_URL = "https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales/records";
const PER_PAGE = 25;
const MIN_INTERVAL_MS = 160; // < 7 requêtes/s

let lastCall = 0;
async function throttle() {
  const wait = lastCall + MIN_INTERVAL_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall = Date.now();
}

async function getJson<T>(url: string, attempts = 4): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    await throttle();
    try {
      const res = await request(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} : ${(await res.text()).slice(0, 200)}`), { fatal: true });
      return (await res.json()) as T;
    } catch (e) {
      if ((e as { fatal?: boolean }).fatal) throw e;
      lastError = e;
      await new Promise((r) => setTimeout(r, 600 * 2 ** i));
    }
  }
  const err = lastError as (Error & { cause?: { code?: string; message?: string } }) | undefined;
  const cause = err?.cause?.code ?? err?.cause?.message;
  throw new Error(`Registre injoignable (${err?.message ?? "erreur réseau"}${cause ? ` : ${cause}` : ""})`);
}

// ---------------------------------------------------------------------------
// Recherche d'entreprises

type RawOfficer = {
  nom?: string | null;
  prenoms?: string | null;
  annee_de_naissance?: string | null;
  qualite?: string | null;
  type_dirigeant?: string | null;
  siren?: string | null;
  denomination?: string | null;
};

export type RawCompany = {
  siren: string;
  nom_complet?: string | null;
  nom_raison_sociale?: string | null;
  activite_principale?: string | null;
  categorie_entreprise?: string | null;
  nature_juridique?: string | null;
  date_creation?: string | null;
  tranche_effectif_salarie?: string | null;
  annee_tranche_effectif_salarie?: string | null;
  nombre_etablissements_ouverts?: number | null;
  opposition_diffusion_commerciale?: boolean | null;
  etat_administratif?: string | null;
  siege?: {
    libelle_commune?: string | null;
    code_postal?: string | null;
    departement?: string | null;
    region?: string | null;
  } | null;
  dirigeants?: RawOfficer[] | null;
  finances?: Record<string, { ca?: number | null; resultat_net?: number | null }> | null;
};

type SearchResponse = { results: RawCompany[]; total_results: number; page: number; total_pages: number };

const toKeur = (eur: number | null | undefined) => (eur === null || eur === undefined ? null : Math.round(eur / 1000));

function titleCase(s: string): string {
  return s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

export function normalizeOfficer(o: RawOfficer): Officer {
  if (o.type_dirigeant === "personne morale") {
    return { name: o.denomination ?? "Personne morale", role: o.qualite ?? null, birthYear: null, kind: "morale", siren: o.siren ?? null };
  }
  const first = (o.prenoms ?? "").split(/\s+/)[0] ?? "";
  const name = [first && titleCase(first), o.nom].filter(Boolean).join(" ") || "Dirigeant";
  const year = o.annee_de_naissance ? Number(o.annee_de_naissance) : null;
  return { name, role: o.qualite ?? null, birthYear: year && Number.isFinite(year) ? year : null, kind: "physique", siren: null };
}

export function normalizeCompany(r: RawCompany): Company {
  const finances: FinanceYear[] = Object.entries(r.finances ?? {})
    .map(([year, f]) => ({ year: Number(year), caKeur: toKeur(f?.ca), resultatNetKeur: toKeur(f?.resultat_net) }))
    .filter((f) => Number.isFinite(f.year))
    .sort((a, b) => a.year - b.year);
  const cat = r.categorie_entreprise;
  return {
    siren: r.siren,
    name: r.nom_raison_sociale || r.nom_complet || r.siren,
    naf: r.activite_principale ?? null,
    categorie: cat === "PME" || cat === "ETI" || cat === "GE" ? cat : null,
    natureJuridique: r.nature_juridique ?? null,
    dateCreation: r.date_creation ?? null,
    effectifTranche: r.tranche_effectif_salarie && r.tranche_effectif_salarie !== "NN" ? r.tranche_effectif_salarie : null,
    effectifYear: r.annee_tranche_effectif_salarie ? Number(r.annee_tranche_effectif_salarie) : null,
    siegeCommune: r.siege?.libelle_commune ?? null,
    siegeCodePostal: r.siege?.code_postal ?? null,
    siegeDepartement: r.siege?.departement ?? null,
    siegeRegion: r.siege?.region ?? null,
    nbEtablissementsOuverts: r.nombre_etablissements_ouverts ?? 0,
    oppositionProspection: Boolean(r.opposition_diffusion_commerciale),
    officers: (r.dirigeants ?? []).map(normalizeOfficer),
    finances,
  };
}

/** Paramètres de recherche pour une thèse (montants de la thèse en k€, API en euros). */
export function searchParamsFor(thesis: Pick<Thesis, "nafCodes" | "effectifTranches" | "regions" | "caMinKeur" | "caMaxKeur">, page: number) {
  const p = new URLSearchParams({ etat_administratif: "A", per_page: String(PER_PAGE), page: String(page) });
  if (thesis.nafCodes.length) p.set("activite_principale", thesis.nafCodes.join(","));
  if (thesis.effectifTranches.length) p.set("tranche_effectif_salarie", thesis.effectifTranches.join(","));
  if (thesis.regions.length) p.set("region", thesis.regions.join(","));
  if (thesis.caMinKeur !== null) p.set("ca_min", String(Math.round(thesis.caMinKeur * 1000)));
  if (thesis.caMaxKeur !== null) p.set("ca_max", String(Math.round(thesis.caMaxKeur * 1000)));
  return p;
}

/**
 * Univers d'une thèse. Le filtre région de l'API porte sur n'importe quel
 * établissement : on ne garde ici que les entreprises dont le siège est dans la zone.
 */
export async function fetchUniverse(
  thesis: Thesis,
  maxCompanies = 250,
): Promise<{ companies: Company[]; totalResults: number; scanned: number }> {
  const companies: Company[] = [];
  let totalResults = 0;
  let scanned = 0;
  const maxPages = Math.ceil(maxCompanies / PER_PAGE);
  for (let page = 1; page <= maxPages; page++) {
    const data = await getJson<SearchResponse>(`${SEARCH_URL}?${searchParamsFor(thesis, page)}`);
    totalResults = data.total_results;
    for (const raw of data.results) {
      scanned++;
      if (raw.etat_administratif && raw.etat_administratif !== "A") continue;
      const c = normalizeCompany(raw);
      if (thesis.regions.length && c.siegeRegion && !thesis.regions.includes(c.siegeRegion)) continue;
      companies.push(c);
    }
    if (page >= data.total_pages) break;
  }
  return { companies, totalResults, scanned };
}

/** Une entreprise par son SIREN (fiche cible hors univers). */
export async function fetchCompany(siren: string): Promise<Company | null> {
  const data = await getJson<SearchResponse>(`${SEARCH_URL}?q=${encodeURIComponent(siren)}&per_page=1`);
  const hit = data.results.find((r) => r.siren === siren);
  return hit ? normalizeCompany(hit) : null;
}

// ---------------------------------------------------------------------------
// BODACC

export type RawBodacc = {
  registre?: string[] | null;
  dateparution?: string | null;
  familleavis?: string | null;
  familleavis_lib?: string | null;
  jugement?: string | null;
  modificationsgenerales?: string | null;
  depot?: string | null;
  acte?: string | null;
};

function parseJson(s: string | null | undefined): Record<string, unknown> | null {
  if (!s) return null;
  try {
    return JSON.parse(s) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Une annonce peut citer plusieurs SIREN (cessions) : une ligne par SIREN suivi. */
export function normalizeBodacc(r: RawBodacc, tracked: Set<string>): BodaccEvent[] {
  const sirens = new Set((r.registre ?? []).map((s) => s.replace(/\s/g, "")).filter((s) => tracked.has(s)));
  if (!r.dateparution || sirens.size === 0) return [];
  const depot = parseJson(r.depot);
  const jugement = parseJson(r.jugement);
  const modif = parseJson(r.modificationsgenerales);
  const acte = parseJson(r.acte);
  const typeDepot = typeof depot?.typeDepot === "string" ? depot.typeDepot : null;
  const detail =
    (typeof jugement?.nature === "string" && jugement.nature) ||
    (typeof modif?.descriptif === "string" && modif.descriptif) ||
    (typeof (acte?.descriptif) === "string" && (acte.descriptif as string)) ||
    (typeDepot && `${typeDepot}${typeof depot?.dateCloture === "string" ? ` (clôture ${depot.dateCloture})` : ""}`) ||
    null;
  return [...sirens].map((siren) => ({
    siren,
    date: r.dateparution as string,
    family: r.familleavis ?? "inconnue",
    label: r.familleavis_lib ?? r.familleavis ?? "Annonce",
    detail,
    confidential: Boolean(typeDepot && /confidentialit/i.test(typeDepot)),
  }));
}

/** Annonces BODACC depuis `sinceIso` pour une liste de SIREN (lots de 20). */
export async function fetchBodacc(sirens: string[], sinceIso: string): Promise<BodaccEvent[]> {
  const tracked = new Set(sirens);
  const out: BodaccEvent[] = [];
  for (let i = 0; i < sirens.length; i += 20) {
    const batch = sirens.slice(i, i + 20);
    // Le champ registre contient le SIREN avec et sans espaces.
    const spaced = batch.map((s) => `${s.slice(0, 3)} ${s.slice(3, 6)} ${s.slice(6)}`);
    const list = [...batch, ...spaced].map((s) => `"${s}"`).join(",");
    const where = `registre in (${list}) and dateparution >= date'${sinceIso}'`;
    for (let offset = 0; offset < 1000; offset += 100) {
      const params = new URLSearchParams({
        where,
        limit: "100",
        offset: String(offset),
        order_by: "dateparution desc",
        select: "registre,dateparution,familleavis,familleavis_lib,jugement,modificationsgenerales,depot,acte",
      });
      const data = await getJson<{ total_count: number; results: RawBodacc[] }>(`${BODACC_URL}?${params}`);
      for (const r of data.results) out.push(...normalizeBodacc(r, tracked));
      if (offset + 100 >= data.total_count) break;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Holdings : remonter aux dirigeants personnes physiques

/** SIREN des holdings présidant ou gérant l'entreprise. */
export function holdingSirens(c: Company): string[] {
  return c.officers.filter((o) => o.kind === "morale" && o.siren && o.role && !/commissaire/i.test(o.role)).map((o) => o.siren as string);
}

/**
 * Ajoute à l'entreprise les dirigeants exécutifs personnes physiques de sa holding,
 * avec la mention « via » : c'est souvent là que se trouve le fondateur.
 */
export function mergeHoldingOfficers(c: Company, holding: Company): Company {
  const already = new Set(c.officers.map((o) => `${o.name}|${o.birthYear}`));
  const added: Officer[] = holding.officers
    .filter((o) => o.kind === "physique" && o.role && /pr[ée]sident|g[ée]rant|directeur g[ée]n[ée]ral|pdg/i.test(o.role) && !/commissaire/i.test(o.role))
    .filter((o) => !already.has(`${o.name}|${o.birthYear}`))
    .map((o) => ({ ...o, role: `${o.role} de ${holding.name} (holding)` }));
  return { ...c, officers: [...c.officers, ...added] };
}

/** Enrichit les entreprises présidées par une holding (au plus `max` holdings interrogées). */
export async function enrichWithHoldings(companies: Company[], max = 150): Promise<Company[]> {
  const wanted = [...new Set(companies.flatMap(holdingSirens))].slice(0, max);
  const holdings = new Map<string, Company>();
  for (const siren of wanted) {
    try {
      const h = await fetchCompany(siren);
      if (h) holdings.set(siren, h);
    } catch {
      // holding introuvable ou registre indisponible : on garde l'entreprise telle quelle
    }
  }
  return companies.map((c) => holdingSirens(c).reduce((acc, s) => (holdings.has(s) ? mergeHoldingOfficers(acc, holdings.get(s)!) : acc), c));
}
