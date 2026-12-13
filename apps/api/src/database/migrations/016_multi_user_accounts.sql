-- Migration: 016_multi_user_accounts.sql
-- Description: Schema multi-usuário (users, system_settings, user_settings e isolamento por user_id)

PRAGMA foreign_keys = OFF;

-- 1. Tabela de usuários (sem credenciais hardcoded no repositório)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT NOT NULL COLLATE NOCASE UNIQUE,
  email TEXT COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin', 'member')) DEFAULT 'member',
  is_active INTEGER NOT NULL DEFAULT 1,
  token_version INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Separação de settings em system_settings (global) e user_settings (por usuário)
CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, key),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

INSERT OR IGNORE INTO system_settings (key, value, updated_at)
SELECT key, value, updated_at
FROM settings
WHERE key = 'allowed_origins';

INSERT OR IGNORE INTO system_settings (key, value)
VALUES ('allowed_origins', '');

INSERT OR IGNORE INTO system_settings (key, value)
VALUES ('registration_mode', 'open');

-- Preserva temporariamente preferências legadas de moeda e CDI para a migration local transferir ao admin
INSERT OR IGNORE INTO system_settings (key, value, updated_at)
SELECT '_legacy_' || key, value, updated_at
FROM settings
WHERE key IN ('app_currency', 'cdi_annual_rate');

DROP TABLE settings;

-- 3. Categorias financeiras por usuário + flags de padrão e fallback
ALTER TABLE financial_categories ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE financial_categories ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0;
ALTER TABLE financial_categories ADD COLUMN fallback_key TEXT CHECK(fallback_key IN ('income_other', 'expense_other'));

UPDATE financial_categories
SET is_default = 1
WHERE id IN (
  'cat_inc_salary',
  'cat_inc_freelance',
  'cat_inc_yields',
  'cat_inc_other',
  'cat_exp_housing',
  'cat_exp_food',
  'cat_exp_transport',
  'cat_exp_health',
  'cat_exp_leisure',
  'cat_exp_education',
  'cat_exp_other'
);

UPDATE financial_categories SET fallback_key = 'income_other' WHERE id = 'cat_inc_other';
UPDATE financial_categories SET fallback_key = 'expense_other' WHERE id = 'cat_exp_other';

CREATE INDEX IF NOT EXISTS idx_financial_categories_user_type
  ON financial_categories(user_id, category_type);

-- 4. Adição de user_id e índices compostos nas tabelas de negócio
ALTER TABLE credit_cards ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_credit_cards_user ON credit_cards(user_id);

ALTER TABLE credit_card_invoices ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_credit_card_invoices_user_card_month
  ON credit_card_invoices(user_id, credit_card_id, competence_month);

ALTER TABLE recurring_rules ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_recurring_rules_user_active
  ON recurring_rules(user_id, is_active);

ALTER TABLE income ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_income_user_received_date
  ON income(user_id, received_date);

ALTER TABLE expenses ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_expenses_user_expense_date
  ON expenses(user_id, expense_date);
CREATE INDEX IF NOT EXISTS idx_expenses_user_card_month
  ON expenses(user_id, credit_card_id, invoice_month);

ALTER TABLE cash_transactions ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_cash_transactions_user_date
  ON cash_transactions(user_id, transaction_date);

ALTER TABLE investment_transactions ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_inv_transactions_user_date
  ON investment_transactions(user_id, transaction_date);
CREATE INDEX IF NOT EXISTS idx_inv_transactions_user_asset_date
  ON investment_transactions(user_id, asset_id, transaction_date);

ALTER TABLE dividends ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_dividends_user_payment_date
  ON dividends(user_id, payment_date);
CREATE INDEX IF NOT EXISTS idx_dividends_user_asset
  ON dividends(user_id, asset_id);

ALTER TABLE fixed_income_investments ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_fixed_income_user_app_date
  ON fixed_income_investments(user_id, application_date);

-- 5. Recriação de tabelas com constraints UNIQUE escopadas por user_id

-- 5a. assets: ticker UNIQUE -> UNIQUE(user_id, ticker)
CREATE TABLE assets_new (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  ticker TEXT NOT NULL,
  name TEXT NOT NULL,
  asset_type TEXT NOT NULL CHECK(asset_type IN ('stock', 'fii', 'etf', 'bdr', 'fixed_income', 'other')),
  description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, ticker)
);

INSERT INTO assets_new (id, ticker, name, asset_type, description, created_at, updated_at)
SELECT id, ticker, name, asset_type, description, created_at, updated_at
FROM assets;

DROP TABLE assets;
ALTER TABLE assets_new RENAME TO assets;

CREATE INDEX IF NOT EXISTS idx_assets_type ON assets(asset_type);
CREATE INDEX IF NOT EXISTS idx_assets_user_type ON assets(user_id, asset_type);

-- 5b. investment_positions: asset_id UNIQUE -> UNIQUE(user_id, asset_id)
CREATE TABLE investment_positions_new (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  asset_id TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 0 CHECK(quantity >= 0),
  average_price_cents REAL NOT NULL DEFAULT 0 CHECK(average_price_cents >= 0),
  total_cost_cents INTEGER NOT NULL DEFAULT 0,
  realized_pnl_cents INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, asset_id),
  FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE
);

INSERT INTO investment_positions_new (
  id, asset_id, quantity, average_price_cents, total_cost_cents, realized_pnl_cents, updated_at
)
SELECT id, asset_id, quantity, average_price_cents, total_cost_cents, realized_pnl_cents, updated_at
FROM investment_positions;

DROP TABLE investment_positions;
ALTER TABLE investment_positions_new RENAME TO investment_positions;

CREATE INDEX IF NOT EXISTS idx_investment_positions_asset ON investment_positions(asset_id);
CREATE INDEX IF NOT EXISTS idx_inv_positions_user_asset ON investment_positions(user_id, asset_id);

-- 5c. patrimonial_snapshots: reference_date UNIQUE -> UNIQUE(user_id, reference_date)
CREATE TABLE patrimonial_snapshots_new (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  reference_date TEXT NOT NULL,
  cash_balance_cents INTEGER NOT NULL DEFAULT 0,
  investment_value_cents INTEGER NOT NULL DEFAULT 0,
  total_patrimony_cents INTEGER NOT NULL DEFAULT 0,
  total_invested_cents INTEGER NOT NULL DEFAULT 0,
  unrealized_pnl_cents INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, reference_date)
);

INSERT INTO patrimonial_snapshots_new (
  id, reference_date, cash_balance_cents, investment_value_cents,
  total_patrimony_cents, total_invested_cents, unrealized_pnl_cents,
  created_at, updated_at
)
SELECT id, reference_date, cash_balance_cents, investment_value_cents,
       total_patrimony_cents, total_invested_cents, unrealized_pnl_cents,
       created_at, updated_at
FROM patrimonial_snapshots;

DROP TABLE patrimonial_snapshots;
ALTER TABLE patrimonial_snapshots_new RENAME TO patrimonial_snapshots;

CREATE INDEX IF NOT EXISTS idx_snapshots_date ON patrimonial_snapshots(reference_date);
CREATE INDEX IF NOT EXISTS idx_snapshots_user_date ON patrimonial_snapshots(user_id, reference_date);

PRAGMA foreign_keys = ON;
