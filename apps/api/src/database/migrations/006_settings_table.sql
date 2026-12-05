-- Migration: 006_settings_table.sql
-- Description: Tabela de configurações locais (chave/valor) para PIN local, origens permitidas e moeda padrão

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO settings (key, value) VALUES
  ('require_pin_on_startup', 'false'),
  ('allowed_origins', ''),
  ('app_currency', 'BRL');
