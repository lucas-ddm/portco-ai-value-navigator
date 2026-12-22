// Façade serveur : lit la base et assemble les résultats de lib/metrics.ts.
// Utilisée par les pages et par les outils du chat (lib/chat-tools.ts).
import { loadDataset } from "./db";
import {
  adoptionRate,
  aiRecurringCost,
  aiTotals,
  buildAiRows,
  buildPortcoViews,
  fundTotals,
  initiativeAlerts,
  isBridgeBalanced,
  exitDateOf as exitDateOfValuations,
  kpiProgress,
  l5Evidence,
  nextStep,
  proofSplit,
  quarantinedEbitda,
  lastActuals,
  monthlySeries,
  pilotVsControl,
  provenEbitda,
  stageFunnel,
  ytdVsBudget,
  type InitiativeAlert,
  type L5Evidence,
} from "./metrics";
import type { AiInitiative, Dataset, Initiative, Portco } from "./types";

export function getFundOverview() {
  const data = loadDataset();
  const views = buildPortcoViews(data);
  const totals = fundTotals(views.map((v) => v.performance));
  return {
    fund: data.fund,
    totals,
    portcos: views.map(({ portco, deal, valuation, performance: p, bridge }) => ({
      id: portco.id,
      name: portco.name,
      sector: portco.sector,
      status: portco.status,
      entryDate: deal.entry_date,
      ownership: deal.fund_ownership,
      invested: p.invested,
      value: p.value,
      distributed: p.distributed,
      totalValue: p.totalValue,
      moic: p.moic,
      irr: p.irr,
      ltmEbitda: valuation.ltm_ebitda,
      multiple: valuation.multiple,
      valuationMethod: portco.valuation_method,
      /** Agrégat de valorisation (EBITDA, ou CA pour une valorisation sur le CA) : entrée et dernier LTM. */
      basisEntry: portco.valuation_method === "ev_revenue" ? deal.ltm_revenue_entry : deal.ltm_ebitda_entry,
      basisNow: portco.valuation_method === "ev_revenue" ? valuation.ltm_revenue : valuation.ltm_ebitda,
      /** 24 derniers mois de réel pour la mini-courbe. */
      trend: lastActuals(
        monthlySeries(data.financials, portco.id, portco.valuation_method === "ev_revenue" ? "revenue" : "ebitda"),
        24,
      ),
      bridgeBalanced: isBridgeBalanced(bridge),
    })),
  };
}

export type FundOverview = ReturnType<typeof getFundOverview>;

export function listPortcoIds(): string[] {
  return loadDataset().portcos.map((p) => p.id);
}

export type InitiativeRow = {
  initiative: Initiative;
  portcoName: string;
  ai: AiInitiative | null;
  proven: number; // EBITDA prouvé (L5, validé DAF, piste d'audit conforme)
  quarantined: number; // validé L5 mais écarté faute de piste d'audit conforme
  alerts: InitiativeAlert[];
  progress: number | null;
  recurringCost: number | null;
  adoption: number | null;
  evidence: L5Evidence;
  nextStep: string;
};

function exitDateOf(data: Dataset, portcoId: string): string | null {
  return exitDateOfValuations(data.valuations, portcoId);
}

function toRow(data: Dataset, initiative: Initiative, portco: Portco, ai: AiInitiative | null): InitiativeRow {
  const evidence = l5Evidence(initiative, portco, data.auditLog, exitDateOf(data, portco.id));
  return {
    initiative,
    portcoName: portco.name,
    ai,
    proven: provenEbitda(initiative, portco, evidence),
    quarantined: quarantinedEbitda(initiative, portco, evidence),
    alerts: initiativeAlerts(initiative, portco, ai ?? undefined, evidence),
    progress: kpiProgress(initiative),
    recurringCost: ai ? aiRecurringCost(ai) : null,
    adoption: ai ? adoptionRate(ai) : null,
    evidence,
    nextStep: nextStep(initiative, portco, ai, evidence, exitDateOf(data, portco.id)),
  };
}

export function listInitiatives(filter: { portcoId?: string; aiOnly?: boolean; stage?: string } = {}): InitiativeRow[] {
  const data = loadDataset();
  return data.initiatives
    .filter((i) => !filter.portcoId || i.portco_id === filter.portcoId)
    .filter((i) => !filter.aiOnly || i.is_ai === 1)
    .filter((i) => !filter.stage || i.stage === filter.stage)
    .map((i) => {
      const portco = data.portcos.find((p) => p.id === i.portco_id)!;
      const ai = data.aiInitiatives.find((a) => a.initiative_id === i.id) ?? null;
      return toRow(data, i, portco, ai);
    });
}

export function getPortcoDetail(portcoId: string) {
  const data = loadDataset();
  const view = buildPortcoViews(data).find((v) => v.portco.id === portcoId);
  if (!view) return null;
  const metric = view.portco.valuation_method === "ev_revenue" ? "revenue" : "ebitda";
  return {
    ...view,
    asOf: data.fund.as_of_date,
    bridgeBalanced: isBridgeBalanced(view.bridge),
    ebitdaSeries: monthlySeries(data.financials, portcoId, "ebitda"),
    revenueSeries: monthlySeries(data.financials, portcoId, "revenue"),
    ytdEbitda: ytdVsBudget(data.financials, portcoId, "ebitda", data.fund.as_of_date),
    ytdRevenue: ytdVsBudget(data.financials, portcoId, "revenue", data.fund.as_of_date),
    valuationMetric: metric,
    initiatives: listInitiatives({ portcoId }),
  };
}

export type PortcoDetail = NonNullable<ReturnType<typeof getPortcoDetail>>;

export function getAiOverview() {
  const data = loadDataset();
  const rows = buildAiRows(data);
  const portcoOf = (i: Initiative) => data.portcos.find((p) => p.id === i.portco_id)!;
  const totals = aiTotals(rows);
  return {
    totals,
    split: proofSplit(totals),
    funnel: stageFunnel(rows),
    funnelAll: stageFunnel(
      data.initiatives.map((i) => {
        const portco = portcoOf(i);
        return { initiative: i, portco, evidence: l5Evidence(i, portco, data.auditLog, exitDateOf(data, portco.id)) };
      }),
    ),
    initiatives: rows.map((r) => ({
      ...toRow(data, r.initiative, r.portco, r.ai),
      pilot: pilotVsControl(data.initiativeKpis, r.initiative),
    })),
  };
}

export type AiOverview = ReturnType<typeof getAiOverview>;

export function getPilotVsControl(initiativeId: string) {
  const data = loadDataset();
  const initiative = data.initiatives.find((i) => i.id === initiativeId);
  if (!initiative) return null;
  const ai = data.aiInitiatives.find((a) => a.initiative_id === initiativeId) ?? null;
  return { initiative, ai, result: pilotVsControl(data.initiativeKpis, initiative) };
}

export function listInitiativeIds(): string[] {
  return loadDataset().initiatives.map((i) => i.id);
}

export function getInitiativeDetail(initiativeId: string) {
  const data = loadDataset();
  const initiative = data.initiatives.find((i) => i.id === initiativeId);
  if (!initiative) return null;
  const portco = data.portcos.find((p) => p.id === initiative.portco_id)!;
  const ai = data.aiInitiatives.find((a) => a.initiative_id === initiativeId) ?? null;
  return {
    ...toRow(data, initiative, portco, ai),
    portco,
    exitDate: exitDateOf(data, portco.id),
    pilot: pilotVsControl(data.initiativeKpis, initiative),
    trail: data.auditLog
      .filter((l) => l.entity === "initiative" && l.entity_id === initiativeId)
      .sort((a, b) => b.ts.localeCompare(a.ts)),
  };
}

export type InitiativeDetail = NonNullable<ReturnType<typeof getInitiativeDetail>>;

/** Journal d'audit complet, le plus récent d'abord, avec le contrôle des validations L5. */
export function getAuditJournal() {
  const data = loadDataset();
  const rows = listInitiatives();
  const byId = new Map(rows.map((r) => [r.initiative.id, r]));
  const entries = [...data.auditLog]
    .sort((a, b) => b.ts.localeCompare(a.ts) || b.id - a.id)
    .map((entry) => {
      const row = entry.entity === "initiative" ? byId.get(entry.entity_id) : undefined;
      return {
        entry,
        initiativeName: row?.initiative.name ?? null,
        portcoId: row?.initiative.portco_id ?? (entry.entity === "portco" ? entry.entity_id : null),
        portcoName: row?.portcoName ?? data.portcos.find((p) => entry.entity === "portco" && p.id === entry.entity_id)?.name ?? null,
        isAi: row?.initiative.is_ai === 1,
        evidence: entry.action === "validate_L5" && row ? row.evidence : null,
      };
    });
  const checked = rows.filter((r) => r.evidence.applicable);
  return {
    entries,
    validations: checked.length,
    conforming: checked.filter((r) => r.evidence.conforming).length,
    anomalies: checked.filter((r) => !r.evidence.conforming),
  };
}
