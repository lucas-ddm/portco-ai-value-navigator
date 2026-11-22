// Types du module Sourcing (origination de cibles sur le marché français).
// Montants stockés en k€, comme le reste de l'application.

/** Thèse d'investissement : niches (codes NAF) et boîte d'achat. */
export type Thesis = {
  id: number;
  name: string;
  /** Une phrase : pourquoi ce secteur, quel plan de création de valeur. */
  rationale: string;
  nafCodes: string[]; // ex. ["33.12Z", "71.12B"]
  effectifTranches: string[]; // codes INSEE, ex. ["21", "22"]
  regions: string[]; // codes région INSEE ; vide = France entière
  caMinKeur: number | null;
  caMaxKeur: number | null;
  createdAt: string;
  refreshedAt: string | null;
};

export type ThesisInput = Omit<Thesis, "id" | "createdAt" | "refreshedAt">;

export type Officer = {
  name: string;
  role: string | null;
  birthYear: number | null;
  /** "personne physique" | "personne morale" */
  kind: "physique" | "morale";
  /** SIREN de la personne morale dirigeante (holding), le cas échéant. */
  siren: string | null;
};

export type FinanceYear = { year: number; caKeur: number | null; resultatNetKeur: number | null };

/** Entreprise telle que normalisée depuis l'API Recherche d'entreprises. */
export type Company = {
  siren: string;
  name: string;
  naf: string | null;
  categorie: "PME" | "ETI" | "GE" | null;
  natureJuridique: string | null;
  dateCreation: string | null;
  effectifTranche: string | null;
  effectifYear: number | null;
  siegeCommune: string | null;
  siegeCodePostal: string | null;
  siegeDepartement: string | null;
  siegeRegion: string | null;
  nbEtablissementsOuverts: number;
  /** L'entreprise s'oppose à l'usage commercial de ses données (Sirene). */
  oppositionProspection: boolean;
  officers: Officer[];
  finances: FinanceYear[];
};

export type BodaccFamily =
  | "dpc"
  | "modification"
  | "creation"
  | "radiation"
  | "collective"
  | "vente"
  | "immatriculation"
  | "conciliation"
  | "divers"
  | "retablissement_professionnel"
  | "inconnue";

export type BodaccEvent = {
  siren: string;
  date: string; // AAAA-MM-JJ
  family: BodaccFamily | string;
  label: string;
  detail: string | null;
  /** Dépôt de comptes avec déclaration de confidentialité. */
  confidential: boolean;
};

export const PIPELINE_STATUSES = ["a_qualifier", "a_contacter", "contacte", "en_discussion", "ecarte"] as const;
export type PipelineStatus = (typeof PIPELINE_STATUSES)[number];

export type Brief = {
  siren: string;
  thesisId: number;
  kind: "fiche" | "lettre";
  text: string;
  mode: "llm" | "sans_llm";
  createdAt: string;
};
