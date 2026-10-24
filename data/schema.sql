-- PortCo AI Value Navigator : schéma de données (compatible SQLite et Postgres)
-- Montants en k€ sauf mention contraire. Données 100 % fictives.

CREATE TABLE fund (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  vintage INTEGER,
  size_keur REAL,
  currency TEXT DEFAULT 'EUR',
  as_of_date TEXT                      -- date de valorisation courante
);

CREATE TABLE portcos (
  id TEXT PRIMARY KEY,
  fund_id TEXT REFERENCES fund(id),
  name TEXT NOT NULL,
  sector TEXT,
  hq_city TEXT,
  status TEXT CHECK (status IN ('active','realized')),
  valuation_method TEXT CHECK (valuation_method IN ('ev_ebitda','ev_revenue')),
  ceo TEXT,
  cfo TEXT,
  deal_partner TEXT
);

CREATE TABLE deals (                   -- conditions d'entrée
  portco_id TEXT PRIMARY KEY REFERENCES portcos(id),
  entry_date TEXT,
  ltm_revenue_entry REAL,
  ltm_ebitda_entry REAL,
  entry_multiple REAL,                 -- x EBITDA ou x CA selon valuation_method
  ev_entry REAL,
  net_debt_entry REAL,
  equity_entry_100 REAL,               -- equity à 100 %
  fund_ownership REAL,                 -- part du fonds (0-1)
  fund_invested_entry REAL
);

CREATE TABLE add_ons (
  id TEXT PRIMARY KEY,
  portco_id TEXT REFERENCES portcos(id),
  name TEXT,
  close_date TEXT,
  ltm_revenue REAL,
  ltm_ebitda REAL,
  price_ev REAL,
  debt_financed REAL,
  equity_injected_100 REAL
);

CREATE TABLE financials (              -- format long, mensuel
  portco_id TEXT REFERENCES portcos(id),
  period TEXT,                         -- AAAA-MM
  version TEXT CHECK (version IN ('actual','budget','bp')),
  metric TEXT,                         -- revenue, gross_margin, opex, ebitda, capex, net_debt, headcount
  value REAL,
  PRIMARY KEY (portco_id, period, version, metric)
);

CREATE TABLE fund_cashflows (          -- flux du point de vue du fonds
  id INTEGER PRIMARY KEY,
  portco_id TEXT REFERENCES portcos(id),
  date TEXT,
  type TEXT CHECK (type IN ('investment','follow_on','distribution')),
  amount REAL                          -- négatif = sortie de cash du fonds
);

CREATE TABLE valuations (
  portco_id TEXT REFERENCES portcos(id),
  as_of_date TEXT,
  basis TEXT,                          -- 'ltm' ou 'exit'
  ltm_revenue REAL,
  ltm_ebitda REAL,
  multiple REAL,
  ev REAL,
  net_debt REAL,
  equity_100 REAL,
  fund_equity_value REAL,
  PRIMARY KEY (portco_id, as_of_date)
);

CREATE TABLE initiatives (             -- registre du plan de création de valeur
  id TEXT PRIMARY KEY,
  portco_id TEXT REFERENCES portcos(id),
  name TEXT,
  category TEXT,                       -- topline, operations, cash, digital, organisation, esg, build_up
  is_ai INTEGER,
  pnl_line TEXT,                       -- revenue, gross_margin, opex, ebitda, working_capital
  conversion_mechanism TEXT,           -- revenue, price_mix, cost_removed, cost_avoided, cash
  owner TEXT,
  start_date TEXT,
  stage TEXT CHECK (stage IN ('L0','L1','L2','L3','L4','L5')),
  status TEXT CHECK (status IN ('on_track','at_risk','off_track','done')),
  kpi_name TEXT,
  kpi_baseline REAL,
  kpi_target REAL,
  kpi_current REAL,
  ebitda_target_keur REAL,
  ebitda_forecast_keur REAL,
  ebitda_validated_keur REAL,          -- non nul uniquement en L5, validé par le DAF
  cash_impact_keur REAL,
  managerial_decision TEXT,
  decision_signed INTEGER,
  validated_by TEXT,
  validated_at TEXT
);

CREATE TABLE ai_initiatives (          -- extension IA du registre
  initiative_id TEXT PRIMARY KEY REFERENCES initiatives(id),
  use_case TEXT,
  tech_stack TEXT,
  build_cost_keur REAL,
  run_cost_keur_yr REAL,               -- hors tokens : hébergement, licences, maintenance
  token_cost_keur_yr REAL,
  users_target INTEGER,
  users_active INTEGER,
  measurement_status TEXT CHECK (measurement_status IN ('no_baseline','baseline','pilot_running','measured')),
  pilot_scope TEXT,
  control_scope TEXT,
  hours_saved_yr REAL                  -- métrique d'activité, jamais comptée comme gain P&L
);

CREATE TABLE initiative_kpis (         -- séries pilote / témoin
  initiative_id TEXT REFERENCES initiatives(id),
  period TEXT,
  grp TEXT CHECK (grp IN ('pilot','control','all')),
  value REAL,
  PRIMARY KEY (initiative_id, period, grp)
);

CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY,
  ts TEXT,
  actor TEXT,
  entity TEXT,
  entity_id TEXT,
  action TEXT,
  detail TEXT
);
