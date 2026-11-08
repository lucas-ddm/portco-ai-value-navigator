// Mise en forme pour l'affichage (fr-FR). Montants stockés en k€, affichés en M€
// avec une décimale. Aucun calcul métier ici.

const nf1 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** k€ -> "12,3 M€". Un montant non nul qui s'arrondirait à 0,0 s'affiche "< 0,1 M€". */
export function meur(keur: number | null | undefined, opts: { sign?: boolean } = {}): string {
  if (keur === null || keur === undefined || Number.isNaN(keur)) return "–";
  const m = keur / 1000;
  if (keur !== 0 && Math.abs(m) < 0.05) return `${m < 0 ? "> -" : "< "}0,1 M€`;
  const s = nf1.format(m);
  return `${opts.sign && m > 0 ? "+" : ""}${s} M€`;
}

/** k€ -> nombre en M€ (1 décimale), pour les axes de graphiques. */
export function toMeur(keur: number): number {
  return Math.round(keur / 100) / 10;
}

export const multiple = (x: number | null | undefined) => (x === null || x === undefined ? "–" : `${nf2.format(x)}x`);
export const pct = (x: number | null | undefined, digits = 1) =>
  x === null || x === undefined
    ? "–"
    : `${new Intl.NumberFormat("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(x * 100)} %`;
export const int = (x: number | null | undefined) => (x === null || x === undefined ? "–" : nf0.format(x));
export const hours = (h: number) => `${nf0.format(h)} h/an`;

export function date(iso: string | null | undefined): string {
  if (!iso) return "–";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return d ? `${d}/${m}/${y}` : `${m}/${y}`;
}

export function kpiValue(x: number | null | undefined): string {
  if (x === null || x === undefined) return "–";
  if (Math.abs(x) < 1) return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 4 }).format(x);
  return nf1.format(x).replace(/,0$/, "");
}

export const STAGE_LABEL: Record<string, string> = {
  L0: "L0 · Idée",
  L1: "L1 · Cadrée",
  L2: "L2 · Baseline",
  L3: "L3 · Pilote",
  L4: "L4 · Mesurée",
  L5: "L5 · Validée DAF",
};

export const STATUS_LABEL: Record<string, string> = {
  on_track: "En ligne",
  at_risk: "À risque",
  off_track: "En retard",
  done: "Terminée",
};

export const MEASUREMENT_LABEL: Record<string, string> = {
  no_baseline: "Sans baseline",
  baseline: "Baseline posée",
  pilot_running: "Pilote en cours",
  measured: "Mesurée vs témoin",
};

export const MECHANISM_LABEL: Record<string, string> = {
  revenue: "Chiffre d'affaires",
  price_mix: "Prix / mix",
  cost_removed: "Coût supprimé",
  cost_avoided: "Coût évité",
  cash: "Cash",
};

export const PNL_LABEL: Record<string, string> = {
  revenue: "CA",
  gross_margin: "Marge brute",
  opex: "Opex",
  ebitda: "EBITDA",
  working_capital: "BFR",
};

export const CATEGORY_LABEL: Record<string, string> = {
  topline: "Croissance",
  operations: "Opérations",
  cash: "Cash",
  digital: "Digital",
  organisation: "Organisation",
  esg: "ESG",
  build_up: "Build-up",
};

export const ALERT_LABEL: Record<string, string> = {
  no_baseline: "Sans baseline",
  decision_unsigned: "Décision non signée",
  hours_without_pnl: "Heures sans conversion P&L",
  low_adoption: "Adoption < 50 %",
  off_track: "À risque / en retard",
};

export const EVIDENCE_LABEL: Record<string, string> = {
  missing_log: "Validation absente du journal",
  not_cfo: "Validée par un autre que le DAF",
  amount_mismatch: "Montant du journal différent",
  after_exit: "Validée après la cession",
  log_without_l5: "Validation au journal sans stade L5",
};

export const ACTION_LABEL: Record<string, string> = {
  create: "Création",
  validate_L5: "Validation L5",
  revoke_L5: "Révocation L5",
  stage_change: "Changement de stade",
  decision_signed: "Décision signée",
  tracking_update: "Mise à jour du suivi",
  reporting_import: "Import de reporting",
};

export function dateTime(iso: string): string {
  const [d, t] = iso.split("T");
  return t ? `${date(d)} ${t.slice(0, 5)}` : date(d);
}

export const STAGE_REQUIREMENT_LABEL: Record<string, string> = {
  L0: "Idée enregistrée au registre",
  L1: "KPI et ligne du P&L définis",
  L2: "Situation de départ (baseline) mesurée",
  L3: "Objectif EBITDA chiffré, pilote lancé",
  L4: "Effet mesuré, prévision EBITDA renseignée",
  L5: "Impact validé par le DAF de la participation",
};
