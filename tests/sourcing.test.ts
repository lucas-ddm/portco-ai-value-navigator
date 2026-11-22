import { describe, expect, it } from "vitest";
import { buildPrompt, factSheet, fallbackBrief } from "@/lib/sourcing/brief";
import { holdingSirens, mergeHoldingOfficers, normalizeBodacc, normalizeCompany, searchParamsFor, type RawCompany } from "@/lib/sourcing/registre";
import {
  bandScore,
  computeScores,
  flags,
  linearScore,
  ownership,
  rankTargets,
  revenueCagr,
  scoreCompany,
  seniorExecutive,
  universeSummary,
} from "@/lib/sourcing/scoring";
import { bodaccSince } from "@/lib/sourcing/service";
import * as store from "@/lib/sourcing/store";
import type { BodaccEvent, Company, Thesis } from "@/lib/sourcing/types";

// Réponse réelle de l'API Recherche d'entreprises, réduite aux champs utilisés.
const RAW: RawCompany = {
  siren: "123456789",
  nom_complet: "MAINTENANCE ALPES (MA)",
  nom_raison_sociale: "MAINTENANCE ALPES",
  activite_principale: "33.12Z",
  categorie_entreprise: "PME",
  nature_juridique: "5710",
  date_creation: "1994-03-01",
  tranche_effectif_salarie: "21",
  annee_tranche_effectif_salarie: "2024",
  nombre_etablissements_ouverts: 3,
  opposition_diffusion_commerciale: false,
  etat_administratif: "A",
  siege: { libelle_commune: "GRENOBLE", code_postal: "38000", departement: "38", region: "84" },
  dirigeants: [
    { nom: "MARTIN", prenoms: "JEAN-PIERRE LOUIS", annee_de_naissance: "1960", qualite: "Président de SAS", type_dirigeant: "personne physique" },
    { nom: "MARTIN", prenoms: "CLAIRE", annee_de_naissance: "1990", qualite: "Directeur Général", type_dirigeant: "personne physique" },
    { nom: "DUPONT", prenoms: "PAUL", annee_de_naissance: "1950", qualite: "Commissaire aux comptes titulaire", type_dirigeant: "personne physique" },
  ],
  finances: { "2023": { ca: 12_000_000, resultat_net: 600_000 }, "2025": { ca: 14_520_000, resultat_net: 1_016_400 } },
};

const THESIS: Thesis = {
  id: 1,
  name: "Maintenance industrielle — AURA",
  rationale: "Consolider un marché fragmenté.",
  nafCodes: ["33.12Z"],
  effectifTranches: ["21", "22"],
  regions: ["84"],
  caMinKeur: 5000,
  caMaxKeur: 50000,
  createdAt: "2026-01-01",
  refreshedAt: null,
};

const ASOF = "2026-11-22";
const company = (over: Partial<Company> = {}): Company => ({ ...normalizeCompany(RAW), ...over });

describe("normalisation des registres", () => {
  it("convertit les montants en k€ et trie les exercices", () => {
    const c = normalizeCompany(RAW);
    expect(c.finances).toEqual([
      { year: 2023, caKeur: 12000, resultatNetKeur: 600 },
      { year: 2025, caKeur: 14520, resultatNetKeur: 1016 },
    ]);
    expect(c.name).toBe("MAINTENANCE ALPES");
    expect(c.siegeRegion).toBe("84");
  });

  it("normalise les dirigeants (prénom usuel, personne morale)", () => {
    const c = normalizeCompany({
      ...RAW,
      dirigeants: [
        ...RAW.dirigeants!,
        { denomination: "HOLDING MARTIN", siren: "987654321", qualite: "Président de SAS", type_dirigeant: "personne morale" },
      ],
    });
    expect(c.officers[0]).toEqual({ name: "Jean-Pierre MARTIN", role: "Président de SAS", birthYear: 1960, kind: "physique", siren: null });
    expect(c.officers[3]).toMatchObject({ name: "HOLDING MARTIN", kind: "morale", siren: "987654321" });
  });

  it("ignore la tranche d'effectif non diffusée", () => {
    expect(normalizeCompany({ ...RAW, tranche_effectif_salarie: "NN" }).effectifTranche).toBeNull();
  });

  it("construit les paramètres de recherche en euros", () => {
    const p = searchParamsFor(THESIS, 2);
    expect(p.get("activite_principale")).toBe("33.12Z");
    expect(p.get("tranche_effectif_salarie")).toBe("21,22");
    expect(p.get("ca_min")).toBe("5000000");
    expect(p.get("ca_max")).toBe("50000000");
    expect(p.get("page")).toBe("2");
    expect(p.get("etat_administratif")).toBe("A");
  });

  it("rattache une annonce BODACC aux SIREN suivis et lit la confidentialité", () => {
    const tracked = new Set(["123456789"]);
    const ev = normalizeBodacc(
      {
        registre: ["123 456 789", "123456789", "999999999"],
        dateparution: "2025-07-01",
        familleavis: "dpc",
        familleavis_lib: "Dépôts des comptes",
        depot: JSON.stringify({ dateCloture: "2024-12-31", typeDepot: "Comptes annuels et rapports avec déclaration de confidentialité des comptes" }),
      },
      tracked,
    );
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ siren: "123456789", family: "dpc", confidential: true });
    expect(normalizeBodacc({ registre: ["111111111"], dateparution: "2025-01-01" }, tracked)).toEqual([]);
  });
});

describe("remontée des holdings", () => {
  it("récupère le dirigeant personne physique de la holding de tête", () => {
    const target = normalizeCompany({
      ...RAW,
      dirigeants: [{ denomination: "HOLDING MARTIN", siren: "987654321", qualite: "Président de SAS", type_dirigeant: "personne morale" }],
    });
    expect(holdingSirens(target)).toEqual(["987654321"]);
    const holding = normalizeCompany({
      ...RAW,
      siren: "987654321",
      nom_raison_sociale: "HOLDING MARTIN",
      dirigeants: [
        { nom: "MARTIN", prenoms: "JEAN", annee_de_naissance: "1958", qualite: "Président", type_dirigeant: "personne physique" },
        { nom: "AUDIT", prenoms: "X", annee_de_naissance: "1970", qualite: "Commissaire aux comptes titulaire", type_dirigeant: "personne physique" },
      ],
    });
    const merged = mergeHoldingOfficers(target, holding);
    expect(merged.officers).toHaveLength(2);
    expect(merged.officers[1]).toMatchObject({ name: "Jean MARTIN", birthYear: 1958, role: "Président de HOLDING MARTIN (holding)" });
    expect(seniorExecutive(merged.officers, 2026)?.age).toBe(68);
    expect(ownership(merged)).toBe("holding");
  });
});

describe("scoring", () => {
  it("interpolation linéaire bornée", () => {
    expect(linearScore(50, 50, 68)).toBe(0);
    expect(linearScore(59, 50, 68)).toBe(50);
    expect(linearScore(80, 50, 68)).toBe(100);
    expect(linearScore(75_000, 100_000, 50_000)).toBe(50); // borne décroissante
  });

  it("position dans la boîte d'achat", () => {
    expect(bandScore(10_000, 5000, 50_000)).toBe(100);
    expect(bandScore(3750, 5000, 50_000)).toBe(50);
    expect(bandScore(2500, 5000, 50_000)).toBe(0);
    expect(bandScore(75_000, 5000, 50_000)).toBe(50);
    expect(bandScore(1, null, null)).toBe(100);
  });

  it("TCAM du CA sur les exercices publiés", () => {
    const g = revenueCagr(company().finances)!;
    expect(g.fromYear).toBe(2023);
    expect(g.toYear).toBe(2025);
    expect(g.cagr).toBeCloseTo(0.1, 6); // 12,0 -> 14,52 M€ en 2 ans
    expect(revenueCagr([{ year: 2025, caKeur: 1000, resultatNetKeur: 10 }])).toBeNull();
  });

  it("dirigeant exécutif le plus âgé, hors commissaires aux comptes", () => {
    const s = seniorExecutive(company().officers, 2026)!;
    expect(s.name).toBe("Jean-Pierre MARTIN");
    expect(s.age).toBe(66);
  });

  it("actionnariat probable", () => {
    expect(ownership(company())).toBe("dirigeant");
    expect(ownership(company({ categorie: "GE" }))).toBe("groupe");
    expect(ownership(company({ categorie: "ETI", effectifTranche: "22" }))).toBe("groupe");
    expect(ownership(company({ categorie: "ETI", effectifTranche: "32" }))).toBe("dirigeant");
    expect(
      ownership(company({ officers: [{ name: "HOLDING", role: "Président de SAS", birthYear: null, kind: "morale", siren: "987654321" }] })),
    ).toBe("holding");
    expect(ownership(company({ officers: [] }))).toBe("inconnu");
  });

  it("notes de la cible de référence", () => {
    const r = scoreCompany(company(), THESIS, [], ASOF);
    expect(r.facts.netMargin).toBeCloseTo(0.07, 3);
    // Taille : bande 100 × 0,6 + marge 70 × 0,4 = 88
    expect(r.scores.taille).toBe(88);
    // Dynamique : TCAM 10 % -> (0,10 + 0,05) / 0,25 = 60
    expect(r.scores.dynamique).toBe(60);
    // Transmission : âge 66 -> 89 ; ancienneté 32 ans -> 100 ; dirigeant -> 100 ; 0,6×89 + 0,2×100 + 0,2×100 = 93
    expect(r.scores.transmission).toBe(93);
    // Globale : 0,3×88 + 0,3×60 + 0,4×93 = 81,6 -> 82
    expect(r.scores.global).toBe(82);
    expect(r.scores.coverage).toBe(1);
    expect(r.flags).toEqual([]);
  });

  it("renormalise la note globale sans historique de CA", () => {
    const c = company({ finances: [{ year: 2025, caKeur: 14520, resultatNetKeur: 1016 }] });
    const r = scoreCompany(c, THESIS, [], ASOF);
    expect(r.scores.dynamique).toBeNull();
    expect(r.scores.coverage).toBe(0.7);
    expect(r.scores.global).toBe(Math.round((0.3 * 88 + 0.4 * 93) / 0.7));
  });

  it("transmission sans âge publié : ancienneté et actionnariat", () => {
    const facts = { ...scoreCompany(company(), THESIS, [], ASOF).facts, seniorExecutive: null };
    expect(computeScores(facts, THESIS, []).transmission).toBe(100);
  });

  it("alertes BODACC et exclusion", () => {
    const ev = (family: string, date: string, detail: string | null = null, confidential = false): BodaccEvent => ({
      siren: "123456789",
      date,
      family,
      label: family,
      detail,
      confidential,
    });
    const events = [
      ev("collective", "2023-05-10", "Jugement d'ouverture d'une procédure de redressement judiciaire"),
      ev("modification", "2025-09-01", "Modification survenue sur l'administration."),
      ev("dpc", "2026-07-01", "Comptes annuels", true),
      ev("dpc", "2025-07-01", "Comptes annuels", false),
    ];
    const c = company({ oppositionProspection: true });
    expect(flags(c, events, ASOF)).toEqual(["procedure_collective", "opposition_prospection", "comptes_confidentiels", "changement_direction"]);
    const r = scoreCompany(c, THESIS, events, ASOF);
    expect(r.scores.excluded).toBe(true);
    expect(r.scores.global).toBe(0);
    // Procédure de plus de 5 ans : plus d'alerte.
    expect(flags(company(), [ev("collective", "2020-01-01")], ASOF)).toEqual([]);
  });

  it("classement : exclues en dernier, puis note décroissante", () => {
    const a = scoreCompany(company({ siren: "a" }), THESIS, [], ASOF);
    const b = { ...a, siren: "b", scores: { ...a.scores, global: 95 } };
    const x = { ...a, siren: "x", scores: { ...a.scores, global: 0, excluded: true } };
    expect(rankTargets([x, a, b]).map((r) => r.siren)).toEqual(["b", "a", "x"]);
    expect(universeSummary([x, a, b])).toEqual({ companies: 3, withRevenue: 3, withGrowth: 3, successionCandidates: 3, excluded: 1, priority: 2 });
  });

  it("fenêtre BODACC de 5 ans", () => {
    expect(bodaccSince("2026-11-22")).toBe("2021-11-22");
  });
});

describe("fiche cible et lettre", () => {
  const input = () => {
    const c = company();
    return { thesis: THESIS, company: c, scored: scoreCompany(c, THESIS, [], ASOF), events: [] };
  };

  it("les faits transmis au LLM sont formatés en M€ et calculés en amont", () => {
    const facts = factSheet(input());
    expect(facts).toContain("Chiffre d'affaires 2025 : 14,5 M€");
    expect(facts).toContain("Résultat net 2025 : 1,0 M€ (marge nette 7,0 %)");
    expect(facts).toContain("Croissance annuelle moyenne du CA 2023-2025 : 10,0 %");
    expect(facts.some((l) => l.includes("Jean-Pierre MARTIN, Président de SAS, 66 ans"))).toBe(true);
    expect(buildPrompt("fiche", input())).toContain("Points à vérifier en diligence");
  });

  it("la lettre sans LLM ne cite ni âge ni chiffre", () => {
    const text = fallbackBrief("lettre", input());
    expect(text).toMatch(/^Madame, Monsieur,/);
    expect(text).not.toMatch(/\d+ ans|M€|%/);
  });
});

describe("base sourcing", () => {
  it("garde l'historique financier d'un import à l'autre", () => {
    const id = store.createThesis({ ...THESIS });
    store.saveUniverse(id, [company({ finances: [{ year: 2024, caKeur: 13000, resultatNetKeur: 500 }] })], 1);
    store.saveUniverse(id, [company({ finances: [{ year: 2025, caKeur: 14520, resultatNetKeur: 1016 }] })], 1);
    const [c] = store.thesisCompanies(id);
    expect(c.finances.map((f) => f.year)).toEqual([2024, 2025]);
    store.setPipeline(id, c.siren, "a_contacter", "via expert-comptable", "Analyste");
    expect(store.pipelineFor(id).get(c.siren)).toMatchObject({ status: "a_contacter", updatedBy: "Analyste" });
    store.deleteThesis(id);
    expect(store.getThesis(id)).toBeNull();
  });
});
