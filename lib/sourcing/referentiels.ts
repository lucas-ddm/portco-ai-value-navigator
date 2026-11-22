// Référentiels INSEE utilisés par le module Sourcing (libellés, bornes).

/** Tranches d'effectif salarié Sirene : libellé et bornes [min, max]. */
export const EFFECTIF_TRANCHES: Record<string, { label: string; min: number; max: number | null }> = {
  "00": { label: "0 salarié", min: 0, max: 0 },
  "01": { label: "1 à 2", min: 1, max: 2 },
  "02": { label: "3 à 5", min: 3, max: 5 },
  "03": { label: "6 à 9", min: 6, max: 9 },
  "11": { label: "10 à 19", min: 10, max: 19 },
  "12": { label: "20 à 49", min: 20, max: 49 },
  "21": { label: "50 à 99", min: 50, max: 99 },
  "22": { label: "100 à 199", min: 100, max: 199 },
  "31": { label: "200 à 249", min: 200, max: 249 },
  "32": { label: "250 à 499", min: 250, max: 499 },
  "41": { label: "500 à 999", min: 500, max: 999 },
  "42": { label: "1 000 à 1 999", min: 1000, max: 1999 },
  "51": { label: "2 000 à 4 999", min: 2000, max: 4999 },
  "52": { label: "5 000 à 9 999", min: 5000, max: 9999 },
  "53": { label: "10 000 et plus", min: 10000, max: null },
};

/** Tranches proposées par défaut pour une thèse mid-market (20 à 499 salariés). */
export const MID_MARKET_TRANCHES = ["12", "21", "22", "31", "32"];

export const REGIONS: Record<string, string> = {
  "11": "Île-de-France",
  "24": "Centre-Val de Loire",
  "27": "Bourgogne-Franche-Comté",
  "28": "Normandie",
  "32": "Hauts-de-France",
  "44": "Grand Est",
  "52": "Pays de la Loire",
  "53": "Bretagne",
  "75": "Nouvelle-Aquitaine",
  "76": "Occitanie",
  "84": "Auvergne-Rhône-Alpes",
  "93": "Provence-Alpes-Côte d'Azur",
  "94": "Corse",
  "01": "Guadeloupe",
  "02": "Martinique",
  "03": "Guyane",
  "04": "La Réunion",
  "06": "Mayotte",
};

/** Exemples de niches mid-market (codes NAF rév. 2) pour démarrer une thèse. */
export const NICHES_EXEMPLES: { code: string; label: string }[] = [
  { code: "33.12Z", label: "Réparation de machines et équipements mécaniques" },
  { code: "33.14Z", label: "Réparation d'équipements électriques" },
  { code: "71.12B", label: "Ingénierie, études techniques" },
  { code: "71.20B", label: "Analyses, essais et inspections techniques" },
  { code: "58.29C", label: "Édition de logiciels applicatifs" },
  { code: "62.02A", label: "Conseil en systèmes et logiciels informatiques" },
  { code: "62.01Z", label: "Programmation informatique" },
  { code: "43.22A", label: "Travaux d'installation d'eau et de gaz" },
  { code: "43.21A", label: "Travaux d'installation électrique" },
  { code: "81.21Z", label: "Nettoyage courant des bâtiments" },
  { code: "80.10Z", label: "Activités de sécurité privée" },
  { code: "85.59A", label: "Formation continue d'adultes" },
  { code: "46.69B", label: "Commerce de gros de fournitures et équipements industriels" },
  { code: "28.29B", label: "Fabrication d'autres machines d'usage général" },
  { code: "86.90B", label: "Laboratoires d'analyses médicales" },
  { code: "75.00Z", label: "Activités vétérinaires" },
];

/** Qualités de dirigeants exécutifs (hors commissaires aux comptes, administrateurs). */
export const EXECUTIVE_ROLE = /pr[ée]sident|g[ée]rant|directeur g[ée]n[ée]ral|pdg|dirigeant/i;
export const AUDITOR_ROLE = /commissaire aux comptes/i;

/** Format NAF rév. 2 : "33.12Z". */
export const NAF_PATTERN = /^\d{2}\.\d{2}[A-Z]$/;
