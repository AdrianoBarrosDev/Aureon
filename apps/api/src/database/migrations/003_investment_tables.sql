-- Migration: 003_investment_tables.sql
-- Description: Tabelas de ativos, cotações, operações de investimento e posições consolidadas

-- Cadastro de Ativos Financeiros
CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY,
  ticker TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  asset_type TEXT NOT NULL CHECK(asset_type IN ('stock', 'fii', 'etf', 'bdr', 'fixed_income', 'other')),
  description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Histórico de Cotações
CREATE TABLE IF NOT EXISTS asset_prices (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK(price_cents > 0),
  reference_date TEXT NOT NULL,
  source TEXT NOT NULL CHECK(source IN ('manual', 'external_api')) DEFAULT 'manual',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE,
  UNIQUE(asset_id, reference_date)
);

-- Operações de Compra e Venda
CREATE TABLE IF NOT EXISTS investment_transactions (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL,
  transaction_type TEXT NOT NULL CHECK(transaction_type IN ('buy', 'sell')),
  quantity REAL NOT NULL CHECK(quantity > 0),
  unit_price_cents INTEGER NOT NULL CHECK(unit_price_cents > 0),
  fees_cents INTEGER NOT NULL DEFAULT 0 CHECK(fees_cents >= 0),
  transaction_date TEXT NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE RESTRICT
);

-- Posições Consolidadas (derivadas das operações)
CREATE TABLE IF NOT EXISTS investment_positions (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL UNIQUE,
  quantity REAL NOT NULL DEFAULT 0 CHECK(quantity >= 0),
  average_price_cents REAL NOT NULL DEFAULT 0 CHECK(average_price_cents >= 0),
  total_cost_cents INTEGER NOT NULL DEFAULT 0,
  realized_pnl_cents INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE
);

-- Índices para otimização de consultas
CREATE INDEX IF NOT EXISTS idx_assets_type ON assets(asset_type);
CREATE INDEX IF NOT EXISTS idx_asset_prices_asset_date ON asset_prices(asset_id, reference_date DESC);
CREATE INDEX IF NOT EXISTS idx_investment_transactions_asset_date ON investment_transactions(asset_id, transaction_date);
CREATE INDEX IF NOT EXISTS idx_investment_transactions_date ON investment_transactions(transaction_date);
CREATE INDEX IF NOT EXISTS idx_investment_positions_asset ON investment_positions(asset_id);
