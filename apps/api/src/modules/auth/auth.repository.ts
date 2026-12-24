import type { User as PrismaUser } from '@prisma/client';
import { prisma, toIsoString, toNullableIsoString, type DbClient } from '../../database/prisma.js';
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

function mapUser(row: PrismaUser): UserRow {
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    email: row.email,
    password_hash: row.password_hash,
    role: row.role as UserRole,
    is_active: row.is_active,
    token_version: row.token_version,
    last_login_at: toNullableIsoString(row.last_login_at),
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
}

export class AuthRepository {
  private getDb(db?: DbClient): DbClient {
    return db ?? prisma;
  }

  async countAll(db?: DbClient): Promise<number> {
    return this.getDb(db).user.count();
  }

  async countActiveAdmins(db?: DbClient): Promise<number> {
    return this.getDb(db).user.count({
      where: { role: 'admin', is_active: 1 },
    });
  }

  async findAll(db?: DbClient): Promise<UserRow[]> {
    const rows = await this.getDb(db).user.findMany({
      orderBy: [{ created_at: 'asc' }, { username: 'asc' }],
    });
    return rows.map(mapUser);
  }

  async findById(id: string, db?: DbClient): Promise<UserRow | null> {
    const row = await this.getDb(db).user.findUnique({ where: { id } });
    return row ? mapUser(row) : null;
  }

  async findByUsername(username: string, db?: DbClient): Promise<UserRow | null> {
    const row = await this.getDb(db).user.findFirst({
      where: {
        username: { equals: username.trim(), mode: 'insensitive' },
      },
    });
    return row ? mapUser(row) : null;
  }

  async findByEmail(email: string, db?: DbClient): Promise<UserRow | null> {
    const row = await this.getDb(db).user.findFirst({
      where: {
        email: { equals: email.trim(), mode: 'insensitive' },
      },
    });
    return row ? mapUser(row) : null;
  }

  async findByIdentifier(identifier: string, db?: DbClient): Promise<UserRow | null> {
    const trimmed = identifier.trim();
    const row = await this.getDb(db).user.findFirst({
      where: {
        OR: [
          { username: { equals: trimmed, mode: 'insensitive' } },
          { email: { equals: trimmed, mode: 'insensitive' } },
        ],
      },
    });
    return row ? mapUser(row) : null;
  }

  async create(dto: CreateUserDTO, db?: DbClient): Promise<UserRow> {
    const created = await this.getDb(db).user.create({
      data: {
        id: dto.id,
        name: dto.name,
        username: dto.username,
        email: dto.email,
        password_hash: dto.passwordHash,
        role: dto.role,
        is_active: dto.isActive ?? 1,
        token_version: 1,
      },
    });
    return mapUser(created);
  }

  async updateLastLogin(id: string, db?: DbClient): Promise<void> {
    await this.getDb(db).user.update({
      where: { id },
      data: { last_login_at: new Date() },
    });
  }

  async updateProfile(
    id: string,
    data: { name?: string; email?: string | null },
    db?: DbClient,
  ): Promise<UserRow | null> {
    const database = this.getDb(db);
    const existing = await this.findById(id, database);
    if (!existing) {
      return null;
    }

    const updated = await database.user.update({
      where: { id },
      data: {
        name: data.name ?? existing.name,
        email: data.email !== undefined ? data.email : existing.email,
      },
    });
    return mapUser(updated);
  }

  async updatePasswordAndIncrementTokenVersion(
    id: string,
    passwordHash: string,
    db?: DbClient,
  ): Promise<UserRow | null> {
    const database = this.getDb(db);
    const existing = await this.findById(id, database);
    if (!existing) {
      return null;
    }

    const updated = await database.user.update({
      where: { id },
      data: {
        password_hash: passwordHash,
        token_version: { increment: 1 },
      },
    });
    return mapUser(updated);
  }

  async adminUpdateUser(
    id: string,
    data: AdminUpdateUserDTO,
    db?: DbClient,
  ): Promise<UserRow | null> {
    const database = this.getDb(db);
    const existing = await this.findById(id, database);
    if (!existing) {
      return null;
    }

    const updated = await database.user.update({
      where: { id },
      data: {
        name: data.name ?? existing.name,
        email: data.email !== undefined ? data.email : existing.email,
        role: data.role ?? existing.role,
        is_active: data.isActive !== undefined ? data.isActive : existing.is_active,
        password_hash: data.passwordHash ?? existing.password_hash,
        token_version: data.incrementTokenVersion
          ? existing.token_version + 1
          : existing.token_version,
      },
    });
    return mapUser(updated);
  }

  async deleteById(id: string, db?: DbClient): Promise<boolean> {
    const result = await this.getDb(db).user.deleteMany({
      where: { id },
    });
    return result.count > 0;
  }
}
