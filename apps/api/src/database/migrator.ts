import type { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';
import { getDatabase, runTransaction } from './connection.js';
import type { MigrationRecord, MigrationResult } from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_MIGRATIONS_DIR = path.resolve(__dirname, 'migrations');
export const DEFAULT_LOCAL_MIGRATIONS_DIR = path.resolve(__dirname, 'local-migrations');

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

function applyMigrationsFromDir(
  db: DatabaseSync,
  dir: string,
  namePrefix: string,
  appliedSet: Set<string>,
  applied: string[],
  skipped: string[],
): void {
  if (!fs.existsSync(dir)) {
    return;
  }

  const files = fs
    .readdirSync(dir)
    .filter((file) => file.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b, 'en'));

  for (const file of files) {
    const migrationName = `${namePrefix}${file}`;
    if (appliedSet.has(migrationName)) {
      skipped.push(migrationName);
      continue;
    }

    const filePath = path.join(dir, file);
    const sql = fs.readFileSync(filePath, 'utf-8');

    const togglesForeignKeys = /PRAGMA\s+foreign_keys\s*=\s*OFF/i.test(sql);
    if (togglesForeignKeys) {
      db.exec('PRAGMA foreign_keys = OFF;');
    }

    try {
      runTransaction((txDb) => {
        txDb.exec(sql);
        txDb.prepare('INSERT INTO _migrations (name) VALUES (?)').run(migrationName);
      }, db);
    } finally {
      if (togglesForeignKeys) {
        db.exec('PRAGMA foreign_keys = ON;');
      }
    }

    appliedSet.add(migrationName);
    applied.push(migrationName);
  }
}

function resolveLocalMigrationsDir(
  migrationsDir: string,
  localMigrationsDir?: string,
): string | null {
  if (localMigrationsDir !== undefined) {
    return localMigrationsDir.trim().length > 0 ? path.resolve(localMigrationsDir) : null;
  }

  if (path.resolve(migrationsDir) !== DEFAULT_MIGRATIONS_DIR) {
    return null;
  }

  if (env.LOCAL_MIGRATIONS_DIR) {
    return path.resolve(env.LOCAL_MIGRATIONS_DIR);
  }

  // In tests, do not implicitly load the developer's gitignored local-migrations directory
  // unless explicitly passed via localMigrationsDir or env.LOCAL_MIGRATIONS_DIR.
  if (env.NODE_ENV === 'test') {
    return null;
  }

  return DEFAULT_LOCAL_MIGRATIONS_DIR;
}

export function runMigrations(
  db: DatabaseSync = getDatabase(),
  migrationsDir: string = DEFAULT_MIGRATIONS_DIR,
  localMigrationsDir?: string,
): MigrationResult {
  ensureMigrationsTable(db);

  const appliedSet = getAppliedMigrations(db);
  const applied: string[] = [];
  const skipped: string[] = [];

  applyMigrationsFromDir(db, migrationsDir, '', appliedSet, applied, skipped);

  const resolvedLocalDir = resolveLocalMigrationsDir(migrationsDir, localMigrationsDir);
  if (resolvedLocalDir) {
    applyMigrationsFromDir(db, resolvedLocalDir, 'local:', appliedSet, applied, skipped);
  }

  return { applied, skipped };
}
