-- Migration: 007_credit_cards_tables.sql
-- Description: Tabelas de cartões de crédito, faturas mensais e vínculo com despesas

CREATE TABLE IF NOT EXISTS credit_cards (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  brand TEXT CHECK(brand IN ('visa', 'mastercard', 'elo', 'amex', 'other')) NOT NULL DEFAULT 'mastercard',
  last_four TEXT NOT NULL,
  limit_cents INTEGER NOT NULL CHECK(limit_cents > 0),
  closing_day INTEGER NOT NULL CHECK(closing_day BETWEEN 1 AND 31),
  due_day INTEGER NOT NULL CHECK(due_day BETWEEN 1 AND 31),
  color TEXT DEFAULT '#133C2E',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS credit_card_invoices (
  id TEXT PRIMARY KEY,
  credit_card_id TEXT NOT NULL,
  competence_month TEXT NOT NULL, -- formato YYYY-MM
  closing_date TEXT NOT NULL,     -- formato YYYY-MM-DD
  due_date TEXT NOT NULL,         -- formato YYYY-MM-DD
  status TEXT CHECK(status IN ('open', 'paid')) NOT NULL DEFAULT 'open',
  paid_at TEXT,
  paid_amount_cents INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(credit_card_id, competence_month),
  FOREIGN KEY (credit_card_id) REFERENCES credit_cards(id) ON DELETE CASCADE
);

ALTER TABLE expenses ADD COLUMN credit_card_id TEXT REFERENCES credit_cards(id) ON DELETE SET NULL;
ALTER TABLE expenses ADD COLUMN invoice_month TEXT; -- YYYY-MM
ALTER TABLE expenses ADD COLUMN installment_group_id TEXT;
ALTER TABLE expenses ADD COLUMN installment_number INTEGER;
ALTER TABLE expenses ADD COLUMN installment_total INTEGER;

CREATE INDEX IF NOT EXISTS idx_credit_card_invoices_card_month ON credit_card_invoices(credit_card_id, competence_month);
CREATE INDEX IF NOT EXISTS idx_expenses_credit_card_month ON expenses(credit_card_id, invoice_month);
CREATE INDEX IF NOT EXISTS idx_expenses_installment_group ON expenses(installment_group_id);
