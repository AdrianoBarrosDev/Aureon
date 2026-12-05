-- Migration: 005_patrimony_tables.sql
-- Description: Tabela de snapshots patrimoniais diários para evolução histórica

CREATE TABLE IF NOT EXISTS patrimonial_snapshots (
  id TEXT PRIMARY KEY,
  reference_date TEXT NOT NULL UNIQUE,
  cash_balance_cents INTEGER NOT NULL DEFAULT 0,
  investment_value_cents INTEGER NOT NULL DEFAULT 0,
  total_patrimony_cents INTEGER NOT NULL DEFAULT 0,
  total_invested_cents INTEGER NOT NULL DEFAULT 0,
  unrealized_pnl_cents INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_snapshots_date ON patrimonial_snapshots(reference_date);
