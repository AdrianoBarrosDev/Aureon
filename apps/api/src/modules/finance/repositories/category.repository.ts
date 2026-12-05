import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import type { FinancialCategory, CategoryType } from '../types/index.js';

export interface CreateCategoryDTO {
  id?: string;
  name: string;
  category_type: CategoryType;
  color?: string | null;
}

export interface UpdateCategoryDTO {
  name?: string;
  category_type?: CategoryType;
  color?: string | null;
}

export class CategoryRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(): FinancialCategory[] {
    const stmt = this.db.prepare(`
      SELECT id, name, category_type, color, created_at
      FROM financial_categories
      ORDER BY name ASC
    `);
    return stmt.all() as unknown as FinancialCategory[];
  }

  findByType(type: CategoryType): FinancialCategory[] {
    const stmt = this.db.prepare(`
      SELECT id, name, category_type, color, created_at
      FROM financial_categories
      WHERE category_type = ?
      ORDER BY name ASC
    `);
    return stmt.all(type) as unknown as FinancialCategory[];
  }

  findById(id: string): FinancialCategory | null {
    const stmt = this.db.prepare(`
      SELECT id, name, category_type, color, created_at
      FROM financial_categories
      WHERE id = ?
    `);
    const result = stmt.get(id) as unknown as FinancialCategory | undefined;
    return result ?? null;
  }

  create(dto: CreateCategoryDTO): FinancialCategory {
    const id = dto.id ?? randomUUID();
    const color = dto.color ?? null;

    const stmt = this.db.prepare(`
      INSERT INTO financial_categories (id, name, category_type, color)
      VALUES (?, ?, ?, ?)
    `);
    stmt.run(id, dto.name, dto.category_type, color);

    const created = this.findById(id);
    if (!created) {
      throw new Error(`Falha ao recuperar categoria recém-criada com id ${id}`);
    }
    return created;
  }

  update(id: string, dto: UpdateCategoryDTO): FinancialCategory | null {
    const existing = this.findById(id);
    if (!existing) {
      return null;
    }

    const name = dto.name ?? existing.name;
    const category_type = dto.category_type ?? existing.category_type;
    const color = dto.color !== undefined ? dto.color : existing.color;

    const stmt = this.db.prepare(`
      UPDATE financial_categories
      SET name = ?, category_type = ?, color = ?
      WHERE id = ?
    `);
    stmt.run(name, category_type, color, id);

    return this.findById(id);
  }

  delete(id: string): boolean {
    const stmt = this.db.prepare(`
      DELETE FROM financial_categories
      WHERE id = ?
    `);
    const info = stmt.run(id) as { changes?: number };
    return (info.changes ?? 0) > 0;
  }
}
