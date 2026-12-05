import type { DatabaseSync } from 'node:sqlite';
import { getDatabase } from '../../../database/connection.js';

export interface SettingRow {
  key: string;
  value: string;
  updated_at: string;
}

export class SettingsRepository {
  private getDb(db?: DatabaseSync): DatabaseSync {
    return db ?? getDatabase();
  }

  get(key: string, db?: DatabaseSync): string | null {
    const database = this.getDb(db);
    const row = database
      .prepare('SELECT value FROM settings WHERE key = ?')
      .get(key) as { value: string } | undefined;
    return row ? row.value : null;
  }

  set(key: string, value: string, db?: DatabaseSync): void {
    const database = this.getDb(db);
    database
      .prepare(
        `INSERT INTO settings (key, value, updated_at)
         VALUES (?, ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET
           value = excluded.value,
           updated_at = datetime('now')`,
      )
      .run(key, value);
  }

  delete(key: string, db?: DatabaseSync): void {
    const database = this.getDb(db);
    database.prepare('DELETE FROM settings WHERE key = ?').run(key);
  }

  getAll(db?: DatabaseSync): Record<string, string> {
    const database = this.getDb(db);
    const rows = database
      .prepare('SELECT key, value FROM settings')
      .all() as unknown as Array<{ key: string; value: string }>;

    const result: Record<string, string> = {};
    for (const row of rows) {
      result[row.key] = row.value;
    }
    return result;
  }
}
