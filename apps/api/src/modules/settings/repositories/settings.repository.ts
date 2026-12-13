import type { DatabaseSync } from 'node:sqlite';
import { getDatabase } from '../../../database/connection.js';

export interface SystemSettingRow {
  key: string;
  value: string;
  updated_at: string;
}

export interface UserSettingRow {
  user_id: string;
  key: string;
  value: string;
  updated_at: string;
}

export class SettingsRepository {
  private getDb(db?: DatabaseSync): DatabaseSync {
    return db ?? getDatabase();
  }

  getSystem(key: string, db?: DatabaseSync): string | null {
    const database = this.getDb(db);
    const row = database
      .prepare('SELECT value FROM system_settings WHERE key = ?')
      .get(key) as { value: string } | undefined;
    return row ? row.value : null;
  }

  setSystem(key: string, value: string, db?: DatabaseSync): void {
    const database = this.getDb(db);
    database
      .prepare(
        `INSERT INTO system_settings (key, value, updated_at)
         VALUES (?, ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET
           value = excluded.value,
           updated_at = datetime('now')`,
      )
      .run(key, value);
  }

  deleteSystem(key: string, db?: DatabaseSync): void {
    const database = this.getDb(db);
    database.prepare('DELETE FROM system_settings WHERE key = ?').run(key);
  }

  getAllSystem(db?: DatabaseSync): Record<string, string> {
    const database = this.getDb(db);
    const rows = database
      .prepare('SELECT key, value FROM system_settings')
      .all() as unknown as Array<{ key: string; value: string }>;

    const result: Record<string, string> = {};
    for (const row of rows) {
      result[row.key] = row.value;
    }
    return result;
  }

  getUser(userId: string, key: string, db?: DatabaseSync): string | null {
    const database = this.getDb(db);
    const row = database
      .prepare('SELECT value FROM user_settings WHERE user_id = ? AND key = ?')
      .get(userId, key) as { value: string } | undefined;
    return row ? row.value : null;
  }

  setUser(userId: string, key: string, value: string, db?: DatabaseSync): void {
    const database = this.getDb(db);
    database
      .prepare(
        `INSERT INTO user_settings (user_id, key, value, updated_at)
         VALUES (?, ?, ?, datetime('now'))
         ON CONFLICT(user_id, key) DO UPDATE SET
           value = excluded.value,
           updated_at = datetime('now')`,
      )
      .run(userId, key, value);
  }

  deleteUser(userId: string, key: string, db?: DatabaseSync): void {
    const database = this.getDb(db);
    database.prepare('DELETE FROM user_settings WHERE user_id = ? AND key = ?').run(userId, key);
  }

  getAllUser(userId: string, db?: DatabaseSync): Record<string, string> {
    const database = this.getDb(db);
    const rows = database
      .prepare('SELECT key, value FROM user_settings WHERE user_id = ?')
      .all(userId) as unknown as Array<{ key: string; value: string }>;

    const result: Record<string, string> = {};
    for (const row of rows) {
      result[row.key] = row.value;
    }
    return result;
  }
}
