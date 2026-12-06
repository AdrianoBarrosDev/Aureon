-- Migration: 013_add_vr_card_support.sql
-- Description: Adiciona suporte à bandeira VR (Vale Refeição) nos cartões e vínculo de receita recorrente de recarga

PRAGMA foreign_keys = OFF;

CREATE TABLE credit_cards_new (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  brand TEXT CHECK(brand IN ('visa', 'mastercard', 'elo', 'amex', 'other', 'vr')) NOT NULL DEFAULT 'mastercard',
  last_four TEXT NOT NULL,
  limit_cents INTEGER NOT NULL CHECK(limit_cents > 0),
  closing_day INTEGER CHECK(closing_day BETWEEN 1 AND 31),
  due_day INTEGER CHECK(due_day BETWEEN 1 AND 31),
  recharge_day INTEGER CHECK(recharge_day BETWEEN 1 AND 31),
  color TEXT DEFAULT '#133C2E',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO credit_cards_new (id, name, brand, last_four, limit_cents, closing_day, due_day, color, created_at, updated_at)
SELECT id, name, brand, last_four, limit_cents, closing_day, due_day, color, created_at, updated_at
FROM credit_cards;

DROP TABLE credit_cards;
ALTER TABLE credit_cards_new RENAME TO credit_cards;

PRAGMA foreign_keys = ON;

ALTER TABLE income ADD COLUMN credit_card_id TEXT REFERENCES credit_cards(id) ON DELETE CASCADE;
