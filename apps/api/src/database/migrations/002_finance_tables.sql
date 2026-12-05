-- Migration: 002_finance_tables.sql
-- Description: Tabelas de categorias financeiras, rendimentos, despesas e movimentações de caixa

-- Categorias Financeiras
CREATE TABLE IF NOT EXISTS financial_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category_type TEXT CHECK(category_type IN ('income', 'expense')) NOT NULL,
  color TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Rendimentos Pessoais
CREATE TABLE IF NOT EXISTS income (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL,
  description TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
  received_date TEXT NOT NULL,
  recurrence TEXT CHECK(recurrence IN ('none', 'monthly', 'yearly')) DEFAULT 'none',
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (category_id) REFERENCES financial_categories(id) ON DELETE RESTRICT
);

-- Despesas Pessoais
CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL,
  description TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
  expense_date TEXT NOT NULL,
  due_date TEXT,
  payment_status TEXT CHECK(payment_status IN ('pending', 'paid')) NOT NULL DEFAULT 'paid',
  recurrence TEXT CHECK(recurrence IN ('none', 'monthly', 'yearly')) DEFAULT 'none',
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (category_id) REFERENCES financial_categories(id) ON DELETE RESTRICT
);

-- Movimentações Financeiras de Caixa
CREATE TABLE IF NOT EXISTS cash_transactions (
  id TEXT PRIMARY KEY,
  transaction_type TEXT CHECK(transaction_type IN ('inflow', 'outflow', 'investment_deposit', 'investment_withdrawal')) NOT NULL,
  amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
  transaction_date TEXT NOT NULL,
  description TEXT NOT NULL,
  reference_type TEXT CHECK(reference_type IN ('income', 'expense', 'investment', 'dividend', 'manual')),
  reference_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Índices para otimização de consultas
CREATE INDEX IF NOT EXISTS idx_income_received_date ON income(received_date);
CREATE INDEX IF NOT EXISTS idx_income_category ON income(category_id);
CREATE INDEX IF NOT EXISTS idx_expenses_expense_date ON expenses(expense_date);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category_id);
CREATE INDEX IF NOT EXISTS idx_cash_transactions_date ON cash_transactions(transaction_date);

-- Seeds iniciais de categorias padrão essenciais
INSERT OR IGNORE INTO financial_categories (id, name, category_type, color) VALUES
  ('cat_inc_salary', 'Salário', 'income', '#10B981'),
  ('cat_inc_freelance', 'Freelance', 'income', '#3B82F6'),
  ('cat_inc_yields', 'Rendimentos', 'income', '#8B5CF6'),
  ('cat_inc_other', 'Outras Receitas', 'income', '#6B7280'),
  ('cat_exp_housing', 'Moradia', 'expense', '#EF4444'),
  ('cat_exp_food', 'Alimentação', 'expense', '#F59E0B'),
  ('cat_exp_transport', 'Transporte', 'expense', '#3B82F6'),
  ('cat_exp_health', 'Saúde', 'expense', '#EC4899'),
  ('cat_exp_leisure', 'Lazer', 'expense', '#8B5CF6'),
  ('cat_exp_education', 'Educação', 'expense', '#14B8A6'),
  ('cat_exp_other', 'Outras Despesas', 'expense', '#6B7280');
