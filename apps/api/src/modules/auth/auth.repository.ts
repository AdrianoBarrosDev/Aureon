import type { DatabaseSync } from 'node:sqlite';
import { getDatabase } from '../../database/connection.js';
import type { UserRole, UserRow } from './types/index.js';

export interface CreateUserDTO {
  id: string;
  name: string;
  username: string;
  email: string | null;
  passwordHash: string;
  role: UserRole;
  isActive?: number;
}

export interface AdminUpdateUserDTO {
  name?: string;
  email?: string | null;
  role?: UserRole;
  isActive?: number;
  passwordHash?: string;
  incrementTokenVersion?: boolean;
}

const USER_COLUMNS = `
  id, name, username, email, password_hash, role, is_active, token_version,
  last_login_at, created_at, updated_at
`;

export class AuthRepository {
  private getDb(db?: DatabaseSync): DatabaseSync {
    return db ?? getDatabase();
  }

  countAll(db?: DatabaseSync): number {
    const database = this.getDb(db);
    const row = database.prepare('SELECT COUNT(*) AS total FROM users').get() as { total: number };
    return Number(row.total ?? 0);
  }

  countActiveAdmins(db?: DatabaseSync): number {
    const database = this.getDb(db);
    const row = database
      .prepare("SELECT COUNT(*) AS total FROM users WHERE role = 'admin' AND is_active = 1")
      .get() as { total: number };
    return Number(row.total ?? 0);
  }

  findAll(db?: DatabaseSync): UserRow[] {
    const database = this.getDb(db);
    return database
      .prepare(`SELECT ${USER_COLUMNS} FROM users ORDER BY created_at ASC, username ASC`)
      .all() as unknown as UserRow[];
  }

  findById(id: string, db?: DatabaseSync): UserRow | null {
    const database = this.getDb(db);
    const row = database
      .prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`)
      .get(id) as unknown as UserRow | undefined;
    return row ?? null;
  }

  findByUsername(username: string, db?: DatabaseSync): UserRow | null {
    const database = this.getDb(db);
    const row = database
      .prepare(`SELECT ${USER_COLUMNS} FROM users WHERE username = ?`)
      .get(username.trim()) as unknown as UserRow | undefined;
    return row ?? null;
  }

  findByEmail(email: string, db?: DatabaseSync): UserRow | null {
    const database = this.getDb(db);
    const row = database
      .prepare(`SELECT ${USER_COLUMNS} FROM users WHERE email = ?`)
      .get(email.trim()) as unknown as UserRow | undefined;
    return row ?? null;
  }

  findByIdentifier(identifier: string, db?: DatabaseSync): UserRow | null {
    const database = this.getDb(db);
    const trimmed = identifier.trim();
    const row = database
      .prepare(`SELECT ${USER_COLUMNS} FROM users WHERE username = ? OR email = ?`)
      .get(trimmed, trimmed) as unknown as UserRow | undefined;
    return row ?? null;
  }

  create(dto: CreateUserDTO, db?: DatabaseSync): UserRow {
    const database = this.getDb(db);
    database
      .prepare(
        `INSERT INTO users (id, name, username, email, password_hash, role, is_active, token_version)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      )
      .run(
        dto.id,
        dto.name,
        dto.username,
        dto.email,
        dto.passwordHash,
        dto.role,
        dto.isActive ?? 1,
      );

    const created = this.findById(dto.id, database);
    if (!created) {
      throw new Error(`Falha ao recuperar usuário recém-criado com id ${dto.id}`);
    }
    return created;
  }

  updateLastLogin(id: string, db?: DatabaseSync): void {
    const database = this.getDb(db);
    database
      .prepare(
        `UPDATE users
         SET last_login_at = datetime('now'), updated_at = datetime('now')
         WHERE id = ?`,
      )
      .run(id);
  }

  updateProfile(
    id: string,
    data: { name?: string; email?: string | null },
    db?: DatabaseSync,
  ): UserRow | null {
    const database = this.getDb(db);
    const existing = this.findById(id, database);
    if (!existing) {
      return null;
    }

    const name = data.name ?? existing.name;
    const email = data.email !== undefined ? data.email : existing.email;

    database
      .prepare(
        `UPDATE users
         SET name = ?, email = ?, updated_at = datetime('now')
         WHERE id = ?`,
      )
      .run(name, email, id);

    return this.findById(id, database);
  }

  updatePasswordAndIncrementTokenVersion(
    id: string,
    passwordHash: string,
    db?: DatabaseSync,
  ): UserRow | null {
    const database = this.getDb(db);
    database
      .prepare(
        `UPDATE users
         SET password_hash = ?,
             token_version = token_version + 1,
             updated_at = datetime('now')
         WHERE id = ?`,
      )
      .run(passwordHash, id);

    return this.findById(id, database);
  }

  adminUpdateUser(id: string, data: AdminUpdateUserDTO, db?: DatabaseSync): UserRow | null {
    const database = this.getDb(db);
    const existing = this.findById(id, database);
    if (!existing) {
      return null;
    }

    const name = data.name ?? existing.name;
    const email = data.email !== undefined ? data.email : existing.email;
    const role = data.role ?? existing.role;
    const isActive = data.isActive !== undefined ? data.isActive : existing.is_active;
    const passwordHash = data.passwordHash ?? existing.password_hash;
    const tokenVersion = data.incrementTokenVersion
      ? existing.token_version + 1
      : existing.token_version;

    database
      .prepare(
        `UPDATE users
         SET name = ?,
             email = ?,
             role = ?,
             is_active = ?,
             password_hash = ?,
             token_version = ?,
             updated_at = datetime('now')
         WHERE id = ?`,
      )
      .run(name, email, role, isActive, passwordHash, tokenVersion, id);

    return this.findById(id, database);
  }

  deleteById(id: string, db?: DatabaseSync): boolean {
    const database = this.getDb(db);
    const info = database.prepare('DELETE FROM users WHERE id = ?').run(id) as { changes?: number };
    return (info.changes ?? 0) > 0;
  }
}
