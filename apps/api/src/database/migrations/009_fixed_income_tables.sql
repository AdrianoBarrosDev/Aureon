-- Migration: 009_fixed_income_tables.sql
-- Description: Tabela de investimentos em Renda Fixa e configuração padrão da taxa CDI

CREATE TABLE IF NOT EXISTS fixed_income_investments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  institution TEXT,
  product_type TEXT NOT NULL CHECK(product_type IN ('cdb', 'lci_lca', 'tesouro', 'other')),
  indexer TEXT NOT NULL CHECK(indexer IN ('cdi', 'selic', 'ipca', 'prefixado')),
  rate_value REAL NOT NULL CHECK(rate_value > 0),
  principal_cents INTEGER NOT NULL CHECK(principal_cents > 0),
  application_date TEXT NOT NULL,
  maturity_date TEXT,
  notes TEXT,
  status TEXT NOT NULL CHECK(status IN ('active', 'redeemed')) DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_fixed_income_app_date ON fixed_income_investments(application_date);

INSERT OR IGNORE INTO settings (key, value) VALUES ('cdi_annual_rate', '14.15');
