// Types des tables de data/horizon_iii.db (voir data/schema.sql).
// Tous les montants sont en k€.

export type Fund = {
  id: string;
  name: string;
  vintage: number;
  size_keur: number;
  currency: string;
  as_of_date: string;
};

export type Portco = {
  id: string;
  fund_id: string;
  name: string;
  sector: string;
  hq_city: string;
  status: "active" | "realized";
  valuation_method: "ev_ebitda" | "ev_revenue";
  ceo: string;
  cfo: string;
  deal_partner: string;
};

export type Deal = {
  portco_id: string;
  entry_date: string;
  ltm_revenue_entry: number;
  ltm_ebitda_entry: number;
  entry_multiple: number;
  ev_entry: number;
  net_debt_entry: number;
  equity_entry_100: number;
  fund_ownership: number;
  fund_invested_entry: number;
};

export type AddOn = {
  id: string;
  portco_id: string;
  name: string;
  close_date: string;
  ltm_revenue: number;
  ltm_ebitda: number;
  price_ev: number;
  debt_financed: number;
  equity_injected_100: number;
};

export type FinancialRow = {
  portco_id: string;
  period: string;
  version: "actual" | "budget" | "bp";
  metric: string;
  value: number;
};

export type Cashflow = {
  id: number;
  portco_id: string;
  date: string;
  type: "investment" | "follow_on" | "distribution";
  amount: number; // négatif = sortie de cash du fonds
};

export type Valuation = {
  portco_id: string;
  as_of_date: string;
  basis: "ltm" | "exit";
  ltm_revenue: number;
  ltm_ebitda: number;
  multiple: number;
  ev: number;
  net_debt: number;
  equity_100: number;
  fund_equity_value: number;
};

export type Stage = "L0" | "L1" | "L2" | "L3" | "L4" | "L5";

export type Initiative = {
  id: string;
  portco_id: string;
  name: string;
  category: string;
  is_ai: number;
  pnl_line: string;
  conversion_mechanism: string;
  owner: string;
  start_date: string;
  stage: Stage;
  status: "on_track" | "at_risk" | "off_track" | "done";
  kpi_name: string;
  kpi_baseline: number | null;
  kpi_target: number | null;
  kpi_current: number | null;
  ebitda_target_keur: number | null;
  ebitda_forecast_keur: number | null;
  ebitda_validated_keur: number | null;
  cash_impact_keur: number | null;
  managerial_decision: string;
  decision_signed: number;
  validated_by: string | null;
  validated_at: string | null;
};

export type AiInitiative = {
  initiative_id: string;
  use_case: string;
  tech_stack: string;
  build_cost_keur: number;
  run_cost_keur_yr: number;
  token_cost_keur_yr: number;
  users_target: number;
  users_active: number;
  measurement_status: "no_baseline" | "baseline" | "pilot_running" | "measured";
  pilot_scope: string;
  control_scope: string;
  hours_saved_yr: number;
};

export type InitiativeKpi = {
  initiative_id: string;
  period: string;
  grp: "pilot" | "control" | "all";
  value: number;
};

export type AuditLog = {
  id: number;
  ts: string;
  actor: string;
  entity: string;
  entity_id: string;
  action: string;
  detail: string;
};

export type Dataset = {
  fund: Fund;
  portcos: Portco[];
  deals: Deal[];
  addOns: AddOn[];
  financials: FinancialRow[];
  cashflows: Cashflow[];
  valuations: Valuation[];
  initiatives: Initiative[];
  aiInitiatives: AiInitiative[];
  initiativeKpis: InitiativeKpi[];
  auditLog: AuditLog[];
};
