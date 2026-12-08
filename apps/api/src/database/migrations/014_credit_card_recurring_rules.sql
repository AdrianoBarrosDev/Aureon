-- Migration: 014_credit_card_recurring_rules.sql
-- Description: Vincula regras de recorrência a cartões de crédito/VR para materialização lazy de faturas e recargas

ALTER TABLE recurring_rules ADD COLUMN credit_card_id TEXT REFERENCES credit_cards(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_recurring_rules_credit_card
  ON recurring_rules(credit_card_id) WHERE credit_card_id IS NOT NULL;
