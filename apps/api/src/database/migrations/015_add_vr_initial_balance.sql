-- Migration: 015_add_vr_initial_balance.sql
-- Description: Adiciona saldo inicial/acumulado anterior para cartões VR

ALTER TABLE credit_cards
ADD COLUMN initial_balance_cents INTEGER NOT NULL DEFAULT 0 CHECK(initial_balance_cents >= 0);
