import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDatabaseConnection, checkDatabaseIntegrity, runTransaction } from '../connection.js';
import { runMigrations } from '../migrator.js';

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
});
