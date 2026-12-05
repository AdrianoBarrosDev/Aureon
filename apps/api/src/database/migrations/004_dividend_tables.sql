-- Migration: 004_dividend_tables.sql
-- Description: Tabela de proventos e dividendos vinculados aos ativos financeiros

CREATE TABLE IF NOT EXISTS dividends (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK(event_type IN ('dividend', 'jcp', 'fii_yield', 'amortization', 'other')),
  amount_per_unit_cents REAL NOT NULL CHECK(amount_per_unit_cents > 0),
  quantity_reference REAL NOT NULL CHECK(quantity_reference > 0),
  total_amount_cents INTEGER NOT NULL CHECK(total_amount_cents > 0),
  announcement_date TEXT,
  com_date TEXT NOT NULL,
  ex_date TEXT,
  payment_date TEXT NOT NULL,
  payment_status TEXT NOT NULL CHECK(payment_status IN ('announced', 'pending', 'paid', 'cancelled')) DEFAULT 'announced',
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE RESTRICT
);

-- Índices para otimização de consultas por ativo, datas e status
CREATE INDEX IF NOT EXISTS idx_dividends_asset ON dividends(asset_id);
CREATE INDEX IF NOT EXISTS idx_dividends_payment_date ON dividends(payment_date);
CREATE INDEX IF NOT EXISTS idx_dividends_com_date ON dividends(com_date);
CREATE INDEX IF NOT EXISTS idx_dividends_status ON dividends(payment_status);
