import type { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDatabase, runTransaction } from './connection.js';
import type { MigrationRecord, MigrationResult } from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_MIGRATIONS_DIR = path.resolve(__dirname, 'migrations');

function ensureMigrationsTable(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

function getAppliedMigrations(db: DatabaseSync): Set<string> {
  const rows = db
    .prepare('SELECT id, name, applied_at FROM _migrations ORDER BY id ASC')
    .all() as unknown as MigrationRecord[];
  return new Set(rows.map((row) => row.name));
}

export function runMigrations(
  db: DatabaseSync = getDatabase(),
  migrationsDir: string = DEFAULT_MIGRATIONS_DIR,
): MigrationResult {
  ensureMigrationsTable(db);

  if (!fs.existsSync(migrationsDir)) {
    return { applied: [], skipped: [] };
  }

  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b, 'en'));

  const appliedSet = getAppliedMigrations(db);
  const applied: string[] = [];
  const skipped: string[] = [];

  for (const file of files) {
    if (appliedSet.has(file)) {
      skipped.push(file);
      continue;
    }

    const filePath = path.join(migrationsDir, file);
    const sql = fs.readFileSync(filePath, 'utf-8');

    const togglesForeignKeys = /PRAGMA\s+foreign_keys\s*=\s*OFF/i.test(sql);
    if (togglesForeignKeys) {
      db.exec('PRAGMA foreign_keys = OFF;');
    }

    try {
      runTransaction((txDb) => {
        txDb.exec(sql);
        txDb.prepare('INSERT INTO _migrations (name) VALUES (?)').run(file);
      }, db);
    } finally {
      if (togglesForeignKeys) {
        db.exec('PRAGMA foreign_keys = ON;');
      }
    }

    applied.push(file);
  }

  return { applied, skipped };
}
