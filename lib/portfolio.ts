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
  kpiProgress,
  monthlySeries,
  pilotVsControl,
  provenEbitda,
  stageFunnel,
  ytdVsBudget,
  type InitiativeAlert,
} from "./metrics";
import type { AiInitiative, Initiative, Portco } from "./types";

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
  proven: number;
  alerts: InitiativeAlert[];
  progress: number | null;
  recurringCost: number | null;
  adoption: number | null;
};

function toRow(initiative: Initiative, portco: Portco, ai: AiInitiative | null): InitiativeRow {
  return {
    initiative,
    portcoName: portco.name,
    ai,
    proven: provenEbitda(initiative, portco),
    alerts: initiativeAlerts(initiative, portco, ai ?? undefined),
    progress: kpiProgress(initiative),
    recurringCost: ai ? aiRecurringCost(ai) : null,
    adoption: ai ? adoptionRate(ai) : null,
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
      return toRow(i, portco, ai);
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
  return {
    totals: aiTotals(rows),
    funnel: stageFunnel(rows),
    funnelAll: stageFunnel(data.initiatives.map((i) => ({ initiative: i, portco: portcoOf(i) }))),
    initiatives: rows.map((r) => ({
      ...toRow(r.initiative, r.portco, r.ai),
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

export function getAuditTrail(entityId?: string) {
  const data = loadDataset();
  return data.auditLog.filter((l) => !entityId || l.entity_id === entityId);
}
