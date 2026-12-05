-- Migration: 008_recurring_rules.sql
-- Description: Regras de recorrência performática (materialização sob demanda por mês) para receitas e despesas

CREATE TABLE IF NOT EXISTS recurring_rules (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('income', 'expense')),
  description TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
  category_id TEXT NOT NULL,
  notes TEXT,
  frequency TEXT NOT NULL CHECK(frequency IN ('monthly', 'yearly')),
  day_of_month INTEGER NOT NULL CHECK(day_of_month BETWEEN 1 AND 31),
  start_date TEXT NOT NULL,
  end_date TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS recurring_exclusions (
  rule_id TEXT NOT NULL,
  occurrence_month TEXT NOT NULL,
  PRIMARY KEY (rule_id, occurrence_month),
  FOREIGN KEY (rule_id) REFERENCES recurring_rules(id) ON DELETE CASCADE
);

ALTER TABLE income ADD COLUMN recurrence_rule_id TEXT REFERENCES recurring_rules(id) ON DELETE SET NULL;
ALTER TABLE income ADD COLUMN occurrence_month TEXT;

ALTER TABLE expenses ADD COLUMN recurrence_rule_id TEXT REFERENCES recurring_rules(id) ON DELETE SET NULL;
ALTER TABLE expenses ADD COLUMN occurrence_month TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_income_recurrence_month
  ON income(recurrence_rule_id, occurrence_month) WHERE recurrence_rule_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_expenses_recurrence_month
  ON expenses(recurrence_rule_id, occurrence_month) WHERE recurrence_rule_id IS NOT NULL;
