// Calculs déterministes du cockpit. Fonctions pures : elles ne lisent ni la base
// ni l'horloge, elles reçoivent des données et renvoient des nombres.
// Référence : data/checks.py (les tests reproduisent data/checks_output.txt).
// Montants en k€.
import type {
  AddOn,
  AiInitiative,
  AuditLog,
  Cashflow,
  Dataset,
  Deal,
  FinancialRow,
  Initiative,
  InitiativeKpi,
  Portco,
  Stage,
  Valuation,
} from "./types";
import { STAGE_LABEL } from "./format";

export const STAGES: Stage[] = ["L0", "L1", "L2", "L3", "L4", "L5"];

// ---------------------------------------------------------------- TRI / XIRR

export type Flow = { date: string; amount: number };

function dayNumber(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

/** TRI par dichotomie (200 itérations, base 365,25 j), identique à checks.py. */
export function xirr(flows: Flow[]): number {
  if (flows.length === 0) throw new Error("xirr : aucun flux");
  const t0 = Math.min(...flows.map((f) => dayNumber(f.date)));
  const pts = flows.map((f) => ({ t: (dayNumber(f.date) - t0) / 365.25, a: f.amount }));
  const npv = (r: number) => pts.reduce((s, p) => s + p.a / Math.pow(1 + r, p.t), 0);
  let lo = -0.99;
  let hi = 10.0;
  let mid = 0;
  for (let i = 0; i < 200; i++) {
    mid = (lo + hi) / 2;
    if (npv(mid) > 0) lo = mid;
    else hi = mid;
  }
  return mid;
}

// ------------------------------------------------- Performance participation

export type PortcoPerformance = {
  portcoId: string;
  invested: number; // investissement initial + réinvestissements
  value: number; // valeur résiduelle (part du fonds)
  distributed: number;
  totalValue: number; // valeur résiduelle + distribué
  moic: number;
  irr: number;
  flows: Flow[]; // flux du fonds + valeur résiduelle à la date de valorisation
};

export function portcoPerformance(cashflows: Cashflow[], valuation: Valuation): PortcoPerformance {
  const invested = -cashflows.filter((c) => c.amount < 0).reduce((s, c) => s + c.amount, 0);
  const distributed = cashflows.filter((c) => c.amount > 0).reduce((s, c) => s + c.amount, 0);
  const value = valuation.fund_equity_value;
  const flows: Flow[] = cashflows.map((c) => ({ date: c.date, amount: c.amount }));
  if (value > 0) flows.push({ date: valuation.as_of_date, amount: value });
  return {
    portcoId: valuation.portco_id,
    invested,
    value,
    distributed,
    totalValue: value + distributed,
    moic: (value + distributed) / invested,
    irr: xirr(flows),
    flows,
  };
}

// ------------------------------------------------------------ Pont de valeur

export type ValueBridge = {
  portcoId: string;
  basis: "ebitda" | "revenue"; // agrégat multiplié par le multiple
  equityEntry: number; // equity à 100 % à l'entrée
  equityNow: number; // equity à 100 % à la valorisation (ou à la sortie)
  organic: number; // croissance organique de l'agrégat x multiple d'entrée
  addOns: number; // agrégat acquis x multiple d'entrée
  multiple: number; // variation de multiple x agrégat actuel
  debt: number; // désendettement net
  created: number; // variation d'equity à 100 %
  gap: number; // organique + add-ons + multiple + dette - créée (doit être ~0)
  distributions100: number; // distributions ramenées à 100 % (hors produit de cession)
  reinjected100: number; // equity réinjectée à 100 % pour les add-ons
};

export function valueBridge(
  portco: Portco,
  deal: Deal,
  valuation: Valuation,
  addOns: AddOn[],
  fundDistributed: number,
): ValueBridge {
  const onRevenue = portco.valuation_method === "ev_revenue";
  const b0 = onRevenue ? deal.ltm_revenue_entry : deal.ltm_ebitda_entry;
  const b1 = onRevenue ? valuation.ltm_revenue : valuation.ltm_ebitda;
  const bAdd = addOns.reduce((s, a) => s + (onRevenue ? a.ltm_revenue : a.ltm_ebitda), 0);
  const organic = (b1 - b0 - bAdd) * deal.entry_multiple;
  const addOnEffect = bAdd * deal.entry_multiple;
  const multiple = (valuation.multiple - deal.entry_multiple) * b1;
  const debt = deal.net_debt_entry - valuation.net_debt;
  const created = valuation.equity_100 - deal.equity_entry_100;
  return {
    portcoId: portco.id,
    basis: onRevenue ? "revenue" : "ebitda",
    equityEntry: deal.equity_entry_100,
    equityNow: valuation.equity_100,
    organic,
    addOns: addOnEffect,
    multiple,
    debt,
    created,
    gap: organic + addOnEffect + multiple + debt - created,
    distributions100:
      fundDistributed / deal.fund_ownership - (valuation.basis === "exit" ? valuation.equity_100 : 0),
    reinjected100: addOns.reduce((s, a) => s + a.equity_injected_100, 0),
  };
}

export type BridgeStep = {
  key: "entry" | "organic" | "addOns" | "multiple" | "debt" | "now";
  value: number; // contribution (ou total pour entry / now)
  start: number; // bas de la barre flottante
  end: number; // haut de la barre flottante
  total: boolean;
};

/** Marches du graphique en cascade : equity d'entrée -> effets -> equity actuelle. */
export function bridgeSteps(b: ValueBridge): BridgeStep[] {
  const steps: BridgeStep[] = [{ key: "entry", value: b.equityEntry, start: 0, end: b.equityEntry, total: true }];
  let running = b.equityEntry;
  for (const key of ["organic", "addOns", "multiple", "debt"] as const) {
    const value = b[key];
    steps.push({ key, value, start: Math.min(running, running + value), end: Math.max(running, running + value), total: false });
    running += value;
  }
  steps.push({ key: "now", value: b.equityNow, start: 0, end: b.equityNow, total: true });
  return steps;
}

export const BRIDGE_TOLERANCE_KEUR = 1;

export function isBridgeBalanced(b: ValueBridge): boolean {
  return Math.abs(b.gap) < BRIDGE_TOLERANCE_KEUR;
}

// -------------------------------------------------------------------- Fonds

export type FundTotals = {
  invested: number;
  value: number;
  distributed: number;
  moic: number; // (valeur + distribué) / investi, brut
  irr: number; // TRI brut sur l'ensemble des flux
  dpi: number;
  rvpi: number;
};

export function fundTotals(perfs: PortcoPerformance[]): FundTotals {
  const invested = perfs.reduce((s, p) => s + p.invested, 0);
  const value = perfs.reduce((s, p) => s + p.value, 0);
  const distributed = perfs.reduce((s, p) => s + p.distributed, 0);
  return {
    invested,
    value,
    distributed,
    moic: (value + distributed) / invested,
    irr: xirr(perfs.flatMap((p) => p.flows)),
    dpi: distributed / invested,
    rvpi: value / invested,
  };
}

// -------------------------------------------------------- Initiatives & IA

/**
 * EBITDA prouvé : uniquement au stade L5, validé par le DAF de la participation.
 * Si la piste d'audit est fournie, elle doit être conforme (journal signé par le
 * DAF, même montant, avant cession) : une validation douteuse ne compte pas.
 * Toute autre valeur (cible, prévision, heures gagnées) n'est pas une preuve.
 */
export function provenEbitda(initiative: Initiative, portco: Portco, evidence?: L5Evidence | null): number {
  if (initiative.stage !== "L5") return 0;
  if (!initiative.validated_by || initiative.validated_by !== portco.cfo) return 0;
  if (evidence && !evidence.conforming) return 0;
  return initiative.ebitda_validated_keur ?? 0;
}

export function isProven(initiative: Initiative, portco: Portco, evidence?: L5Evidence | null): boolean {
  return provenEbitda(initiative, portco, evidence) !== 0;
}

/** EBITDA validé en L5 mais écarté faute de piste d'audit conforme. */
export function quarantinedEbitda(initiative: Initiative, portco: Portco, evidence: L5Evidence): number {
  return provenEbitda(initiative, portco) - provenEbitda(initiative, portco, evidence);
}

/** Coût récurrent annuel d'une initiative IA : run (hébergement, licences) + tokens. */
export function aiRecurringCost(ai: AiInitiative): number {
  return ai.run_cost_keur_yr + ai.token_cost_keur_yr;
}

/** Taux d'adoption (utilisateurs actifs / cible), null si pas de cible. */
export function adoptionRate(ai: AiInitiative): number | null {
  return ai.users_target > 0 ? ai.users_active / ai.users_target : null;
}

export type AiTotals = {
  count: number;
  recurringCost: number; // k€/an
  buildCost: number; // k€ cumulés
  provenEbitda: number; // L5 validé DAF
  forecastEbitda: number; // somme des prévisions (non prouvées)
  targetEbitda: number;
  /** Activité seulement : heures des initiatives sans EBITDA validé. Jamais un gain P&L. */
  hoursWithoutPnl: number;
  hoursTotal: number;
  noBaseline: number;
  unsignedDecision: number;
  provenToRecurringCost: number | null; // EBITDA prouvé / dépense récurrente
  provenRecurringCost: number; // coût récurrent des seules initiatives prouvées
  portcoCount: number; // participations ayant au moins une initiative IA
};

export type AiRow = { initiative: Initiative; ai: AiInitiative; portco: Portco; evidence?: L5Evidence };

export function aiTotals(rows: AiRow[]): AiTotals {
  const sum = (f: (r: AiRow) => number) => rows.reduce((s, r) => s + f(r), 0);
  const recurringCost = sum((r) => aiRecurringCost(r.ai));
  const proven = sum((r) => provenEbitda(r.initiative, r.portco, r.evidence));
  return {
    count: rows.length,
    recurringCost,
    buildCost: sum((r) => r.ai.build_cost_keur),
    provenEbitda: proven,
    forecastEbitda: sum((r) => r.initiative.ebitda_forecast_keur ?? 0),
    targetEbitda: sum((r) => r.initiative.ebitda_target_keur ?? 0),
    hoursWithoutPnl: sum((r) => (isProven(r.initiative, r.portco, r.evidence) ? 0 : r.ai.hours_saved_yr)),
    hoursTotal: sum((r) => r.ai.hours_saved_yr),
    noBaseline: rows.filter((r) => r.ai.measurement_status === "no_baseline").length,
    unsignedDecision: rows.filter((r) => !r.initiative.decision_signed).length,
    provenToRecurringCost: recurringCost > 0 ? proven / recurringCost : null,
    provenRecurringCost: sum((r) => (isProven(r.initiative, r.portco, r.evidence) ? aiRecurringCost(r.ai) : 0)),
    portcoCount: new Set(rows.map((r) => r.portco.id)).size,
  };
}

export type StageBucket = { stage: Stage; count: number; target: number; forecast: number; proven: number };

/** Entonnoir L0 → L5 : nombre d'initiatives et EBITDA par stade. */
export function stageFunnel(rows: { initiative: Initiative; portco: Portco; evidence?: L5Evidence }[]): StageBucket[] {
  return STAGES.map((stage) => {
    const at = rows.filter((r) => r.initiative.stage === stage);
    return {
      stage,
      count: at.length,
      target: at.reduce((s, r) => s + (r.initiative.ebitda_target_keur ?? 0), 0),
      forecast: at.reduce((s, r) => s + (r.initiative.ebitda_forecast_keur ?? 0), 0),
      proven: at.reduce((s, r) => s + provenEbitda(r.initiative, r.portco, r.evidence), 0),
    };
  });
}

export type InitiativeAlert =
  | "no_baseline"
  | "decision_unsigned"
  | "hours_without_pnl"
  | "low_adoption"
  | "off_track";

/** Signaux de vigilance déterministes sur une initiative. */
export function initiativeAlerts(
  initiative: Initiative,
  portco: Portco,
  ai?: AiInitiative,
  evidence?: L5Evidence,
): InitiativeAlert[] {
  const alerts: InitiativeAlert[] = [];
  if (ai?.measurement_status === "no_baseline") alerts.push("no_baseline");
  if (!initiative.decision_signed) alerts.push("decision_unsigned");
  if (ai && ai.hours_saved_yr > 0 && !isProven(initiative, portco, evidence)) alerts.push("hours_without_pnl");
  const adoption = ai ? adoptionRate(ai) : null;
  if (adoption !== null && adoption < 0.5) alerts.push("low_adoption");
  if (initiative.status === "off_track" || initiative.status === "at_risk") alerts.push("off_track");
  return alerts;
}

// ------------------------------------------------------- Pilote vs témoin

export type PilotPoint = { period: string; pilot: number; control: number };

export type PilotControlResult = {
  series: PilotPoint[];
  first: PilotPoint | null;
  last: PilotPoint | null;
  pilotChange: number | null;
  controlChange: number | null;
  /** Différence de différences : variation pilote - variation témoin. */
  diffInDiff: number | null;
  /** true si l'écart va dans le sens de la cible (baisse si la cible est sous la baseline). */
  favourable: boolean | null;
};

export function pilotVsControl(kpis: InitiativeKpi[], initiative: Initiative): PilotControlResult {
  const byPeriod = new Map<string, Partial<PilotPoint>>();
  for (const k of kpis) {
    if (k.initiative_id !== initiative.id || k.grp === "all") continue;
    const p = byPeriod.get(k.period) ?? { period: k.period };
    p[k.grp] = k.value;
    byPeriod.set(k.period, p);
  }
  const series = [...byPeriod.values()]
    .filter((p): p is PilotPoint => p.pilot !== undefined && p.control !== undefined)
    .sort((a, b) => a.period.localeCompare(b.period));
  if (series.length < 2) {
    return { series, first: series[0] ?? null, last: series[0] ?? null, pilotChange: null, controlChange: null, diffInDiff: null, favourable: null };
  }
  const first = series[0];
  const last = series[series.length - 1];
  const pilotChange = last.pilot - first.pilot;
  const controlChange = last.control - first.control;
  const diffInDiff = pilotChange - controlChange;
  const { kpi_baseline: base, kpi_target: target } = initiative;
  const favourable =
    base === null || target === null || target === base ? null : target < base ? diffInDiff < 0 : diffInDiff > 0;
  return { series, first, last, pilotChange, controlChange, diffInDiff, favourable };
}

// ------------------------------------------------------- Piste d'audit L5

export type L5EvidenceIssue =
  | "missing_log" // aucune validation L5 au journal
  | "not_cfo" // validée par quelqu'un d'autre que le DAF
  | "amount_mismatch" // montant du journal différent du montant validé
  | "after_exit" // validation postérieure à la cession
  | "log_without_l5"; // validation au journal mais initiative pas en L5

export type L5Evidence = {
  applicable: boolean; // L5 ou validation présente au journal
  conforming: boolean;
  issues: L5EvidenceIssue[];
  entry: AuditLog | null; // dernière validation L5 du journal
  loggedAmount: number | null; // montant lu dans le journal (k€)
};

/** Lit le montant en k€ d'une ligne « Impact EBITDA validé : 650 k€ ». */
export function parseLoggedAmount(detail: string): number | null {
  const m = detail.match(/(-?\d[\d\s\u00a0\u202f]*(?:[.,]\d+)?)\s*k€/);
  return m ? Number(m[1].replace(/[\s\u00a0\u202f]/g, "").replace(",", ".")) : null;
}

/**
 * Contrôle la piste d'audit d'une validation L5 : une entrée au journal, signée
 * par le DAF de la participation, au même montant, avant une éventuelle cession.
 */
export function l5Evidence(
  initiative: Initiative,
  portco: Portco,
  auditLog: AuditLog[],
  exitDate: string | null = null,
): L5Evidence {
  // Dernière décision du journal : une révocation annule la validation précédente.
  const entries = auditLog
    .filter(
      (l) =>
        l.entity === "initiative" && l.entity_id === initiative.id && (l.action === "validate_L5" || l.action === "revoke_L5"),
    )
    .sort((a, b) => a.ts.localeCompare(b.ts) || a.id - b.id);
  const last = entries[entries.length - 1] ?? null;
  const entry = last?.action === "validate_L5" ? last : null;
  const isL5 = initiative.stage === "L5";
  if (!isL5 && !entry) return { applicable: false, conforming: true, issues: [], entry: null, loggedAmount: null };

  const issues: L5EvidenceIssue[] = [];
  const loggedAmount = entry ? parseLoggedAmount(entry.detail) : null;
  if (!isL5) issues.push("log_without_l5");
  if (isL5 && !entry) issues.push("missing_log");
  if (entry && entry.actor !== portco.cfo) issues.push("not_cfo");
  if (entry && isL5 && loggedAmount !== (initiative.ebitda_validated_keur ?? null)) issues.push("amount_mismatch");
  if (entry && exitDate && entry.ts.slice(0, 10) > exitDate) issues.push("after_exit");
  return { applicable: true, conforming: issues.length === 0, issues, entry, loggedAmount };
}

/** Avancement du KPI de la baseline vers la cible (0 = baseline, 1 = cible atteinte). */
export function kpiProgress(initiative: Initiative): number | null {
  const { kpi_baseline: b, kpi_target: t, kpi_current: c } = initiative;
  if (b === null || t === null || c === null || t === b) return null;
  return (c - b) / (t - b);
}

// --------------------------------------------------------- Séries financières

export type MonthlyPoint = { period: string; actual: number | null; budget: number | null; bp: number | null };

export function monthlySeries(financials: FinancialRow[], portcoId: string, metric: string): MonthlyPoint[] {
  const map = new Map<string, MonthlyPoint>();
  for (const f of financials) {
    if (f.portco_id !== portcoId || f.metric !== metric) continue;
    const p = map.get(f.period) ?? { period: f.period, actual: null, budget: null, bp: null };
    p[f.version] = f.value;
    map.set(f.period, p);
  }
  return [...map.values()].sort((a, b) => a.period.localeCompare(b.period));
}

/** Somme d'une métrique sur les mois de [from, to] (inclus) pour une version. */
export function sumPeriod(
  financials: FinancialRow[],
  portcoId: string,
  metric: string,
  version: FinancialRow["version"],
  from: string,
  to: string,
): number {
  return financials
    .filter((f) => f.portco_id === portcoId && f.metric === metric && f.version === version && f.period >= from && f.period <= to)
    .reduce((s, f) => s + f.value, 0);
}

export type YtdVariance = { actual: number; budget: number; variance: number; variancePct: number | null };

/** Réel vs budget en cumul annuel jusqu'au mois de valorisation. */
export function ytdVsBudget(financials: FinancialRow[], portcoId: string, metric: string, asOf: string): YtdVariance {
  const to = asOf.slice(0, 7);
  const from = `${asOf.slice(0, 4)}-01`;
  const actual = sumPeriod(financials, portcoId, metric, "actual", from, to);
  const budget = sumPeriod(financials, portcoId, metric, "budget", from, to);
  return { actual, budget, variance: actual - budget, variancePct: budget !== 0 ? (actual - budget) / Math.abs(budget) : null };
}

// ------------------------------------------------------ Assemblage portefeuille

export type PortcoView = {
  portco: Portco;
  deal: Deal;
  valuation: Valuation;
  addOns: AddOn[];
  cashflows: Cashflow[];
  performance: PortcoPerformance;
  bridge: ValueBridge;
};

/** Combine les tables brutes en vues par participation, dans l'ordre d'entrée (comme checks.py). */
export function buildPortcoViews(data: Dataset): PortcoView[] {
  return [...data.deals]
    .sort((a, b) => a.entry_date.localeCompare(b.entry_date))
    .map((deal) => {
      const portco = data.portcos.find((p) => p.id === deal.portco_id);
      const valuation = data.valuations.find((v) => v.portco_id === deal.portco_id);
      if (!portco || !valuation) throw new Error(`Données incomplètes pour ${deal.portco_id}`);
      const cashflows = data.cashflows.filter((c) => c.portco_id === portco.id);
      const addOns = data.addOns.filter((a) => a.portco_id === portco.id);
      const performance = portcoPerformance(cashflows, valuation);
      return {
        portco,
        deal,
        valuation,
        addOns,
        cashflows,
        performance,
        bridge: valueBridge(portco, deal, valuation, addOns, performance.distributed),
      };
    });
}

export function buildAiRows(data: Dataset): AiRow[] {
  return data.aiInitiatives
    .map((ai) => {
      const initiative = data.initiatives.find((i) => i.id === ai.initiative_id);
      const portco = initiative && data.portcos.find((p) => p.id === initiative.portco_id);
      if (!initiative || !portco) throw new Error(`Initiative IA orpheline ${ai.initiative_id}`);
      const evidence = l5Evidence(initiative, portco, data.auditLog, exitDateOf(data.valuations, portco.id));
      return { initiative, ai, portco, evidence };
    })
    .sort((a, b) => a.initiative.id.localeCompare(b.initiative.id));
}

/** Date de cession (valorisation de sortie), null si la participation est en portefeuille. */
export function exitDateOf(valuations: Valuation[], portcoId: string): string | null {
  const v = valuations.find((x) => x.portco_id === portcoId);
  return v?.basis === "exit" ? v.as_of_date : null;
}

// ------------------------------------------------ Règles de passage de stade

export type TransitionCheck = { allowed: boolean; reasons: string[] };

/** Conditions pour atteindre chaque stade (hors L5, réservé à la validation DAF). */
export const STAGE_REQUIREMENT: Record<Stage, string> = {
  L0: "Idée enregistrée au registre",
  L1: "Indicateur suivi et ligne du P&L visée définis",
  L2: "Valeur de départ de l'indicateur mesurée",
  L3: "Objectif d'EBITDA chiffré, test lancé",
  L4: "Déployée : indicateur suivi, prévision d'EBITDA renseignée",
  L5: "Impact mesuré (contre un groupe témoin pour l'IA) et validé par le DAF",
};

/**
 * Passage d'un stade à l'autre (L0 → L4, un cran à la fois, ou retour d'un cran).
 * L5 ne s'atteint que par validateL5Check ; on ne quitte L5 que par révocation.
 */
export function stageTransitionCheck(
  initiative: Initiative,
  target: Stage,
  exitDate: string | null,
  ai: AiInitiative | null = null,
): TransitionCheck {
  const reasons: string[] = [];
  const from = STAGES.indexOf(initiative.stage);
  const to = STAGES.indexOf(target);
  if (exitDate) reasons.push("Participation cédée : le registre est figé.");
  if (target === "L5") reasons.push("L'étape « Impact validé » s'obtient uniquement par la validation du DAF.");
  if (initiative.stage === "L5") reasons.push("Initiative validée : seul le DAF peut révoquer la validation.");
  if (Math.abs(to - from) !== 1) reasons.push("On avance ou recule d'une seule étape à la fois.");
  if (to > from) {
    if (to >= 1 && (!initiative.kpi_name || !initiative.pnl_line)) reasons.push("Définir l'indicateur suivi et la ligne du P&L visée.");
    if (to >= 2 && initiative.kpi_baseline === null) reasons.push("Mesurer la valeur de départ de l'indicateur.");
    if (to >= 2 && ai?.measurement_status === "no_baseline") reasons.push("Initiative IA : mesurer le point de départ.");
    if (to >= 3 && !(initiative.ebitda_target_keur ?? 0) && !(initiative.cash_impact_keur ?? 0))
      reasons.push("Chiffrer l'objectif d'EBITDA (ou l'impact cash).");
    if (to >= 4 && (initiative.kpi_current === null || initiative.ebitda_forecast_keur === null))
      reasons.push("Renseigner la valeur actuelle de l'indicateur et la prévision d'EBITDA.");
  }
  return { allowed: reasons.length === 0, reasons };
}

/**
 * Validation L5 : par le DAF de la participation uniquement, depuis L4, décision
 * managériale signée, montant positif, mesure contre témoin pour une initiative IA,
 * et pas après la cession.
 */
export function validateL5Check(
  initiative: Initiative,
  portco: Portco,
  actor: string,
  amountKeur: number,
  ai: AiInitiative | null,
  exitDate: string | null,
): TransitionCheck {
  const reasons: string[] = [];
  if (actor !== portco.cfo) reasons.push(`Seul le DAF de ${portco.name} (${portco.cfo}) peut valider.`);
  if (initiative.stage !== "L4") reasons.push("L'initiative doit être à l'étape « Déployée ».");
  if (!initiative.decision_signed) reasons.push("La décision managériale doit être signée.");
  if (!Number.isFinite(amountKeur) || amountKeur <= 0) reasons.push("Le montant validé doit être positif.");
  if (ai && ai.measurement_status !== "measured") reasons.push("Initiative IA : l'effet doit être mesuré contre un groupe témoin.");
  if (exitDate) reasons.push("Participation cédée : plus de validation possible.");
  return { allowed: reasons.length === 0, reasons };
}

export function revokeL5Check(initiative: Initiative, portco: Portco, actor: string): TransitionCheck {
  const reasons: string[] = [];
  if (initiative.stage !== "L5") reasons.push("L'initiative n'est pas validée.");
  if (actor !== portco.cfo) reasons.push(`Seul le DAF de ${portco.name} (${portco.cfo}) peut révoquer.`);
  return { allowed: reasons.length === 0, reasons };
}

// -------------------------------------------------------- Contrôles reporting

/** Écart à l'identité EBITDA = marge brute − opex (k€). 0 si le reporting est cohérent. */
export function ebitdaIdentityGap(grossMargin: number, opex: number, ebitda: number): number {
  return grossMargin - opex - ebitda;
}

/** Écart relatif réel / budget (0,1 = 10 % au-dessus), null si budget nul. */
export function varianceVsBudget(actual: number, budget: number): number | null {
  return budget !== 0 ? (actual - budget) / Math.abs(budget) : null;
}

// ------------------------------------------------------ Lecture « comité »

export type ProofSplit = {
  target: number; // objectif EBITDA (k€)
  proven: number; // prouvé L5
  forecastNotProven: number; // en prévision, pas encore prouvé
  notCovered: number; // objectif sans prévision en face
  provenShare: number | null; // part de l'objectif déjà prouvée
};

/** Décompose l'objectif EBITDA en prouvé / prévision non prouvée / non couvert. */
export function proofSplit(t: { targetEbitda: number; forecastEbitda: number; provenEbitda: number }): ProofSplit {
  const proven = t.provenEbitda;
  const forecastNotProven = Math.max(0, t.forecastEbitda - proven);
  const notCovered = Math.max(0, t.targetEbitda - proven - forecastNotProven);
  return {
    target: t.targetEbitda,
    proven,
    forecastNotProven,
    notCovered,
    provenShare: t.targetEbitda > 0 ? proven / t.targetEbitda : null,
  };
}

/** Part d'une valeur dans un total (0-1), pour les barres proportionnelles. */
export function share(part: number, total: number): number {
  return total > 0 ? Math.max(0, Math.min(1, part / total)) : 0;
}

/**
 * Prochaine étape pour transformer une initiative en EBITDA prouvé.
 * Ordre : piste d'audit, baseline, décision managériale, mesure contre témoin,
 * conditions du stade suivant, validation DAF.
 */
export function nextStep(
  initiative: Initiative,
  portco: Portco,
  ai: AiInitiative | null,
  evidence: L5Evidence | null,
  exitDate: string | null,
): string {
  if (evidence && evidence.applicable && !evidence.conforming) return "Régulariser la piste d'audit de la validation";
  if (initiative.stage === "L5") return "Aucune : impact validé par le DAF";
  if (exitDate) return "Participation cédée";
  if ((ai && ai.measurement_status === "no_baseline") || initiative.kpi_baseline === null) return "Mesurer le point de départ";
  if (!initiative.decision_signed) return "Faire signer la décision managériale";
  if (ai && ai.measurement_status !== "measured") return "Mesurer l'effet contre un groupe témoin";
  const idx = STAGES.indexOf(initiative.stage);
  if (idx < 4) {
    const next = STAGES[idx + 1];
    const check = stageTransitionCheck(initiative, next, exitDate, ai);
    return check.allowed ? `Passer à l'étape « ${STAGE_LABEL[next]} »` : check.reasons[0];
  }
  return `Validation de l'impact par le DAF (${portco.cfo})`;
}

/** Borne d'échelle arrondie à l'entier supérieur (barres de MOIC, etc.). */
export function scaleMax(values: number[], floor = 1): number {
  return Math.max(floor, Math.ceil(Math.max(0, ...values)));
}

/** Totaux de l'entonnoir (toutes initiatives). */
export function funnelTotals(buckets: StageBucket[]): Omit<StageBucket, "stage"> {
  return buckets.reduce(
    (t, b) => ({ count: t.count + b.count, target: t.target + b.target, forecast: t.forecast + b.forecast, proven: t.proven + b.proven }),
    { count: 0, target: 0, forecast: 0, proven: 0 },
  );
}

/**
 * Cohérence stade / mesure d'une initiative IA : pas de stade « Baseline » ou
 * au-delà sans baseline, pas de L5 sans mesure contre témoin.
 */
export function stageMeasurementIssues(initiative: Initiative, ai: AiInitiative | null): string[] {
  if (!ai) return [];
  const issues: string[] = [];
  const idx = STAGES.indexOf(initiative.stage);
  if (idx >= 2 && ai.measurement_status === "no_baseline") issues.push(`${initiative.id} : stade ${initiative.stage} sans baseline`);
  if (initiative.stage === "L5" && ai.measurement_status !== "measured")
    issues.push(`${initiative.id} : impact validé sans mesure contre un groupe témoin`);
  return issues;
}

// ------------------------------------------------------------- Mini-courbes

/** Les n derniers mois de réel d'une série mensuelle. */
export function lastActuals(series: MonthlyPoint[], n: number): number[] {
  return series
    .filter((p) => p.actual !== null)
    .slice(-n)
    .map((p) => p.actual as number);
}

/** Coordonnées SVG d'une mini-courbe dans un cadre w × h (marge de 2 px). */
export function sparkPoints(values: number[], w: number, h: number): string {
  if (values.length < 2) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  return values
    .map((v, i) => `${((i / (values.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 2 - ((v - min) / span) * (h - 4)).toFixed(1)}`)
    .join(" ");
}

/** Croissance relative (0,25 = +25 %), null si la base est nulle ou négative. */
export function growthRate(from: number, to: number): number | null {
  return from > 0 ? (to - from) / from : null;
}
