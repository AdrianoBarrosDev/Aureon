import { randomUUID } from 'node:crypto';
import type { FinancialCategory as PrismaCategory } from '@prisma/client';
import { prisma, toIsoString, type DbClient } from '../../../database/prisma.js';
import type { CategoryType, FallbackCategoryKey, FinancialCategory } from '../types/index.js';

export interface CreateCategoryDTO {
  id?: string;
  name: string;
  category_type: CategoryType;
  color?: string | null;
  is_default?: number;
  fallback_key?: FallbackCategoryKey | null;
}

export interface UpdateCategoryDTO {
  name?: string;
  category_type?: CategoryType;
  color?: string | null;
}

function mapCategory(row: PrismaCategory): FinancialCategory {
  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    category_type: row.category_type as CategoryType,
    color: row.color,
    is_default: row.is_default,
    fallback_key: (row.fallback_key as FallbackCategoryKey | null) ?? null,
    is_protected: Boolean(row.fallback_key),
    created_at: toIsoString(row.created_at),
  };
}

export class CategoryRepository {
  constructor(private readonly db: DbClient = prisma) {}

  private client(tx?: DbClient): DbClient {
    return tx ?? this.db;
  }

  async findAll(userId?: string, tx?: DbClient): Promise<FinancialCategory[]> {
    const rows = await this.client(tx).financialCategory.findMany({
      where: userId !== undefined ? { user_id: userId } : undefined,
      orderBy: { name: 'asc' },
    });
    return rows.map(mapCategory);
  }

  async findByType(userId: string, type: CategoryType, tx?: DbClient): Promise<FinancialCategory[]> {
    const rows = await this.client(tx).financialCategory.findMany({
      where: { user_id: userId, category_type: type },
      orderBy: { name: 'asc' },
    });
    return rows.map(mapCategory);
  }

  async findById(userId: string, id: string, tx?: DbClient): Promise<FinancialCategory | null> {
    const row = await this.client(tx).financialCategory.findFirst({
      where: { id, user_id: userId },
    });
    return row ? mapCategory(row) : null;
  }

  async findFallbackByType(
    userId: string,
    type: CategoryType,
    tx?: DbClient,
  ): Promise<FinancialCategory | null> {
    const fallbackKey: FallbackCategoryKey = type === 'income' ? 'income_other' : 'expense_other';
    const row = await this.client(tx).financialCategory.findFirst({
      where: { user_id: userId, fallback_key: fallbackKey },
    });
    return row ? mapCategory(row) : null;
  }

  async create(userId: string, dto: CreateCategoryDTO, tx?: DbClient): Promise<FinancialCategory> {
    const created = await this.client(tx).financialCategory.create({
      data: {
        id: dto.id ?? randomUUID(),
        user_id: userId,
        name: dto.name,
        category_type: dto.category_type,
        color: dto.color ?? null,
        is_default: dto.is_default ?? 0,
        fallback_key: dto.fallback_key ?? null,
      },
    });
    return mapCategory(created);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateCategoryDTO,
    tx?: DbClient,
  ): Promise<FinancialCategory | null> {
    const database = this.client(tx);
    const existing = await this.findById(userId, id, database);
    if (!existing) {
      return null;
    }

    const updated = await database.financialCategory.update({
      where: { id },
      data: {
        name: dto.name ?? existing.name,
        category_type: dto.category_type ?? existing.category_type,
        color: dto.color !== undefined ? dto.color : existing.color,
      },
    });
    return mapCategory(updated);
  }

  async delete(userId: string, id: string, tx?: DbClient): Promise<boolean> {
    const result = await this.client(tx).financialCategory.deleteMany({
      where: { id, user_id: userId },
    });
    return result.count > 0;
  }
}
