import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDatabaseConnection, checkDatabaseIntegrity, runTransaction } from '../connection.js';
import { DEFAULT_MIGRATIONS_DIR, runMigrations } from '../migrator.js';

describe('SQLite Connection & Migrator', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aureon-db-test-'));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('deve ativar foreign_keys = ON e journal_mode = WAL na conexão', () => {
    const dbPath = path.join(tempDir, 'test.db');
    const db = createDatabaseConnection(dbPath);

    try {
      const fk = db.prepare('PRAGMA foreign_keys;').get() as { foreign_keys: number };
      const jm = db.prepare('PRAGMA journal_mode;').get() as { journal_mode: string };
      const bt = db.prepare('PRAGMA busy_timeout;').get() as { timeout: number };

      expect(fk.foreign_keys).toBe(1);
      expect(jm.journal_mode.toLowerCase()).toBe('wal');
      expect(bt.timeout).toBe(5000);

      const integrity = checkDatabaseIntegrity(db);
      expect(integrity.ok).toBe(true);
    } finally {
      db.close();
    }
  });

  it('deve executar transações com commit e rollback em caso de erro', () => {
    const db = createDatabaseConnection(':memory:');
    try {
      db.exec('CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT NOT NULL);');

      runTransaction((tx) => {
        tx.prepare('INSERT INTO items (name) VALUES (?)').run('item-1');
      }, db);

      expect(() =>
        runTransaction((tx) => {
          tx.prepare('INSERT INTO items (name) VALUES (?)').run('item-2');
          throw new Error('Falha simulada');
        }, db),
      ).toThrow('Falha simulada');

      const rows = db.prepare('SELECT name FROM items').all() as Array<{ name: string }>;
      expect(rows).toHaveLength(1);
      expect(rows[0]?.name).toBe('item-1');
    } finally {
      db.close();
    }
  });

  it('deve aplicar migrations em ordem alfanumérica de forma idempotente', () => {
    const migrationsDir = path.join(tempDir, 'migrations');
    fs.mkdirSync(migrationsDir, { recursive: true });

    fs.writeFileSync(
      path.join(migrationsDir, '001_init.sql'),
      'CREATE TABLE sample_a (id INTEGER PRIMARY KEY, label TEXT NOT NULL);',
    );
    fs.writeFileSync(
      path.join(migrationsDir, '002_second.sql'),
      "INSERT INTO sample_a (id, label) VALUES (1, 'ok');",
    );

    const db = createDatabaseConnection(':memory:');
    try {
      const firstRun = runMigrations(db, migrationsDir);
      expect(firstRun.applied).toEqual(['001_init.sql', '002_second.sql']);
      expect(firstRun.skipped).toEqual([]);

      const secondRun = runMigrations(db, migrationsDir);
      expect(secondRun.applied).toEqual([]);
      expect(secondRun.skipped).toEqual(['001_init.sql', '002_second.sql']);

      const row = db.prepare('SELECT label FROM sample_a WHERE id = 1').get() as { label: string };
      expect(row.label).toBe('ok');
    } finally {
      db.close();
    }
  });

  it('deve fazer rollback e abortar se uma migration falhar', () => {
    const migrationsDir = path.join(tempDir, 'migrations');
    fs.mkdirSync(migrationsDir, { recursive: true });

    fs.writeFileSync(
      path.join(migrationsDir, '001_valid.sql'),
      'CREATE TABLE valid_tbl (id INTEGER PRIMARY KEY);',
    );
    fs.writeFileSync(
      path.join(migrationsDir, '002_invalid.sql'),
      'CREATE TABLE broken_tbl (id INTEGER PRIMARY KEY); INVALID SQL SYNTAX HERE;',
    );

    const db = createDatabaseConnection(':memory:');
    try {
      expect(() => runMigrations(db, migrationsDir)).toThrow();

      const applied = db.prepare('SELECT name FROM _migrations').all() as Array<{ name: string }>;
      expect(applied.map((r) => r.name)).toEqual(['001_valid.sql']);

      const brokenTable = db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='broken_tbl'")
        .get();
      expect(brokenTable).toBeUndefined();
    } finally {
      db.close();
    }
  });

  it('deve aplicar migrations locais opcionais com prefixo local: e ignorar pasta inexistente', () => {
    const migrationsDir = path.join(tempDir, 'migrations');
    const localMigrationsDir = path.join(tempDir, 'local-migrations');
    fs.mkdirSync(migrationsDir, { recursive: true });
    fs.mkdirSync(localMigrationsDir, { recursive: true });

    fs.writeFileSync(
      path.join(migrationsDir, '001_init.sql'),
      'CREATE TABLE sample_b (id INTEGER PRIMARY KEY, label TEXT NOT NULL);',
    );
    fs.writeFileSync(
      path.join(localMigrationsDir, '001_seed.sql'),
      "INSERT INTO sample_b (id, label) VALUES (1, 'local-seed');",
    );

    const db = createDatabaseConnection(':memory:');
    try {
      const missingLocal = runMigrations(
        db,
        migrationsDir,
        path.join(tempDir, 'non-existent-local'),
      );
      expect(missingLocal.applied).toEqual(['001_init.sql']);

      const withLocal = runMigrations(db, migrationsDir, localMigrationsDir);
      expect(withLocal.applied).toEqual(['local:001_seed.sql']);
      expect(withLocal.skipped).toEqual(['001_init.sql']);

      const secondWithLocal = runMigrations(db, migrationsDir, localMigrationsDir);
      expect(secondWithLocal.applied).toEqual([]);
      expect(secondWithLocal.skipped).toEqual(['001_init.sql', 'local:001_seed.sql']);

      const row = db.prepare('SELECT label FROM sample_b WHERE id = 1').get() as { label: string };
      expect(row.label).toBe('local-seed');
    } finally {
      db.close();
    }
  });

  it('deve aplicar todas as migrations reais até 016 preservando integridade e schema multi-usuário', () => {
    const db = createDatabaseConnection(':memory:');
    try {
      const result = runMigrations(db, DEFAULT_MIGRATIONS_DIR, '');
      expect(result.applied).toContain('016_multi_user_accounts.sql');

      const integrity = checkDatabaseIntegrity(db);
      expect(integrity.ok).toBe(true);

      const fkViolations = db.prepare('PRAGMA foreign_key_check;').all();
      expect(fkViolations).toEqual([]);

      const regMode = db
        .prepare("SELECT value FROM system_settings WHERE key = 'registration_mode'")
        .get() as { value: string };
      expect(regMode.value).toBe('open');

      const legacyCurrency = db
        .prepare("SELECT value FROM system_settings WHERE key = '_legacy_app_currency'")
        .get() as { value: string };
      expect(legacyCurrency.value).toBe('BRL');

      const oldSettingsTable = db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='settings'")
        .get();
      expect(oldSettingsTable).toBeUndefined();

      const incFallback = db
        .prepare("SELECT is_default, fallback_key FROM financial_categories WHERE id = 'cat_inc_other'")
        .get() as { is_default: number; fallback_key: string };
      expect(incFallback).toEqual({ is_default: 1, fallback_key: 'income_other' });

      const expFallback = db
        .prepare("SELECT is_default, fallback_key FROM financial_categories WHERE id = 'cat_exp_other'")
        .get() as { is_default: number; fallback_key: string };
      expect(expFallback).toEqual({ is_default: 1, fallback_key: 'expense_other' });

      // Dois usuários distintos podem possuir o mesmo ticker e mesma data de snapshot
      db.prepare(
        "INSERT INTO users (id, name, username, password_hash, role) VALUES ('u1', 'User 1', 'user1', 'hash', 'admin'), ('u2', 'User 2', 'user2', 'hash', 'member')",
      ).run();

      db.prepare(
        "INSERT INTO assets (id, user_id, ticker, name, asset_type) VALUES ('a1', 'u1', 'PETR4', 'Petrobras', 'stock'), ('a2', 'u2', 'PETR4', 'Petrobras', 'stock')",
      ).run();

      db.prepare(
        "INSERT INTO patrimonial_snapshots (id, user_id, reference_date) VALUES ('s1', 'u1', '2026-01-01'), ('s2', 'u2', '2026-01-01')",
      ).run();

      // Índice parcial de recorrência preservado
      const incomeIdx = db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type='index' AND name='idx_income_recurrence_month'",
        )
        .get();
      expect(incomeIdx).toBeDefined();
    } finally {
      db.close();
    }
  });
});
