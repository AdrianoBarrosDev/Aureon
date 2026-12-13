import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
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

type CategoryRow = Omit<FinancialCategory, 'is_protected'>;

const CATEGORY_SELECT_COLUMNS =
  'id, user_id, name, category_type, color, is_default, fallback_key, created_at';

function mapCategoryRow(row: CategoryRow): FinancialCategory {
  return {
    ...row,
    is_protected: Boolean(row.fallback_key),
  };
}

export class CategoryRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(userId: string): FinancialCategory[];
  /** @deprecated Legacy overload until DashboardService migrates to userId in Task 5 */
  findAll(): FinancialCategory[];
  findAll(userId?: string): FinancialCategory[] {
    const stmt = userId
      ? this.db.prepare(`
        SELECT ${CATEGORY_SELECT_COLUMNS}
        FROM financial_categories
        WHERE user_id = ?
        ORDER BY name ASC
      `)
      : this.db.prepare(`
        SELECT ${CATEGORY_SELECT_COLUMNS}
        FROM financial_categories
        ORDER BY name ASC
      `);
    const rows = (userId ? stmt.all(userId) : stmt.all()) as unknown as CategoryRow[];
    return rows.map(mapCategoryRow);
  }

  findByType(userId: string, type: CategoryType): FinancialCategory[] {
    const stmt = this.db.prepare(`
      SELECT ${CATEGORY_SELECT_COLUMNS}
      FROM financial_categories
      WHERE user_id = ? AND category_type = ?
      ORDER BY name ASC
    `);
    const rows = stmt.all(userId, type) as unknown as CategoryRow[];
    return rows.map(mapCategoryRow);
  }

  findById(userId: string, id: string): FinancialCategory | null {
    const stmt = this.db.prepare(`
      SELECT ${CATEGORY_SELECT_COLUMNS}
      FROM financial_categories
      WHERE id = ? AND user_id = ?
    `);
    const result = stmt.get(id, userId) as unknown as CategoryRow | undefined;
    return result ? mapCategoryRow(result) : null;
  }

  findFallbackByType(userId: string, type: CategoryType): FinancialCategory | null {
    const fallbackKey: FallbackCategoryKey = type === 'income' ? 'income_other' : 'expense_other';
    const stmt = this.db.prepare(`
      SELECT ${CATEGORY_SELECT_COLUMNS}
      FROM financial_categories
      WHERE user_id = ? AND fallback_key = ?
      LIMIT 1
    `);
    const result = stmt.get(userId, fallbackKey) as unknown as CategoryRow | undefined;
    return result ? mapCategoryRow(result) : null;
  }

  create(userId: string, dto: CreateCategoryDTO): FinancialCategory {
    const id = dto.id ?? randomUUID();
    const color = dto.color ?? null;
    const isDefault = dto.is_default ?? 0;
    const fallbackKey = dto.fallback_key ?? null;

    const stmt = this.db.prepare(`
      INSERT INTO financial_categories (id, user_id, name, category_type, color, is_default, fallback_key)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(id, userId, dto.name, dto.category_type, color, isDefault, fallbackKey);

    const created = this.findById(userId, id);
    if (!created) {
      throw new Error(`Falha ao recuperar categoria recém-criada com id ${id}`);
    }
    return created;
  }

  update(userId: string, id: string, dto: UpdateCategoryDTO): FinancialCategory | null {
    const existing = this.findById(userId, id);
    if (!existing) {
      return null;
    }

    const name = dto.name ?? existing.name;
    const category_type = dto.category_type ?? existing.category_type;
    const color = dto.color !== undefined ? dto.color : existing.color;

    const stmt = this.db.prepare(`
      UPDATE financial_categories
      SET name = ?, category_type = ?, color = ?
      WHERE id = ? AND user_id = ?
    `);
    stmt.run(name, category_type, color, id, userId);

    return this.findById(userId, id);
  }

  delete(userId: string, id: string): boolean {
    const stmt = this.db.prepare(`
      DELETE FROM financial_categories
      WHERE id = ? AND user_id = ?
    `);
    const info = stmt.run(id, userId) as { changes?: number };
    return (info.changes ?? 0) > 0;
  }
}
