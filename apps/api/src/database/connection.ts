import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { getDatabasePath } from '../config/database.js';
import type { IntegrityCheckResult } from './types.js';

let dbInstance: DatabaseSync | null = null;
let currentDbPath: string = getDatabasePath();

function ensureDatabaseInstance(): DatabaseSync {
  if (!dbInstance) {
    currentDbPath = getDatabasePath();
    dbInstance = createDatabaseConnection(currentDbPath);
  }
  return dbInstance;
}

const dbProxy: DatabaseSync = new Proxy({} as DatabaseSync, {
  get(_target, prop) {
    const activeDb = ensureDatabaseInstance();
    const value = Reflect.get(activeDb, prop, activeDb);
    return typeof value === 'function' ? value.bind(activeDb) : value;
  },
});

function applyPragmas(db: DatabaseSync): void {
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA synchronous = NORMAL;');
}

export function createDatabaseConnection(dbPath: string = getDatabasePath()): DatabaseSync {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new DatabaseSync(dbPath);
  applyPragmas(db);
  return db;
}

export function getDatabase(): DatabaseSync {
  ensureDatabaseInstance();
  return dbProxy;
}

export function setDatabase(db: DatabaseSync | null, dbPath?: string): void {
  dbInstance = db;
  if (dbPath !== undefined) {
    currentDbPath = dbPath;
  } else if (db === null) {
    currentDbPath = getDatabasePath();
  }
}

export function getActiveDatabasePath(): string {
  return currentDbPath;
}

export function closeDatabase(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

export function checkDatabaseIntegrity(db: DatabaseSync = getDatabase()): IntegrityCheckResult {
  const rows = db.prepare('PRAGMA integrity_check;').all() as Array<{ integrity_check?: string }>;
  const details = rows
    .map((row) => row.integrity_check)
    .filter((val): val is string => typeof val === 'string');

  const ok = details.length === 1 && details[0]?.toLowerCase() === 'ok';
  return { ok, details };
}

export function runTransaction<T>(
  fn: (db: DatabaseSync) => T,
  db: DatabaseSync = getDatabase(),
): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn(db);
    db.exec('COMMIT;');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // Ignore rollback errors if transaction was already closed
    }
    throw error;
  }
}
