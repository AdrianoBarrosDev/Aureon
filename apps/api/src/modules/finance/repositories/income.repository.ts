import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import type { Income, RecurrenceType } from '../types/index.js';

export interface CreateIncomeDTO {
  id?: string;
  category_id: string;
  description: string;
  amount_cents: number;
  received_date: string;
  recurrence?: RecurrenceType;
  recurrence_rule_id?: string | null;
  occurrence_month?: string | null;
  notes?: string | null;
}

export interface UpdateIncomeDTO {
  category_id?: string;
  description?: string;
  amount_cents?: number;
  received_date?: string;
  recurrence?: RecurrenceType;
  notes?: string | null;
}

export interface IncomeFilterOptions {
  startDate?: string;
  endDate?: string;
  categoryId?: string;
}

export class IncomeRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(): Income[] {
    const stmt = this.db.prepare(`
      SELECT id, category_id, description, amount_cents, received_date, recurrence,
             recurrence_rule_id, occurrence_month, notes, created_at, updated_at
      FROM income
      ORDER BY received_date DESC, created_at DESC
    `);
    return stmt.all() as unknown as Income[];
  }

  findById(id: string): Income | null {
    const stmt = this.db.prepare(`
      SELECT id, category_id, description, amount_cents, received_date, recurrence,
             recurrence_rule_id, occurrence_month, notes, created_at, updated_at
      FROM income
      WHERE id = ?
    `);
    const result = stmt.get(id) as unknown as Income | undefined;
    return result ?? null;
  }

  findByPeriod(startDate?: string, endDate?: string, categoryId?: string): Income[] {
    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (startDate) {
      conditions.push('received_date >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('received_date <= ?');
      params.push(endDate);
    }
    if (categoryId) {
      conditions.push('category_id = ?');
      params.push(categoryId);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const query = `
      SELECT id, category_id, description, amount_cents, received_date, recurrence,
             recurrence_rule_id, occurrence_month, notes, created_at, updated_at
      FROM income
      ${whereClause}
      ORDER BY received_date DESC, created_at DESC
    `;

    const stmt = this.db.prepare(query);
    return stmt.all(...params) as unknown as Income[];
  }

  sumByPeriod(startDate?: string, endDate?: string, categoryId?: string): number {
    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (startDate) {
      conditions.push('received_date >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('received_date <= ?');
      params.push(endDate);
    }
    if (categoryId) {
      conditions.push('category_id = ?');
      params.push(categoryId);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const query = `
      SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM income
      ${whereClause}
    `;

    const stmt = this.db.prepare(query);
    const result = stmt.get(...params) as { total_cents: number } | undefined;
    return result?.total_cents ?? 0;
  }

  create(dto: CreateIncomeDTO): Income {
    const id = dto.id ?? randomUUID();
    const recurrence = dto.recurrence ?? 'none';
    const notes = dto.notes ?? null;

    const stmt = this.db.prepare(`
      INSERT INTO income (
        id, category_id, description, amount_cents, received_date, recurrence,
        recurrence_rule_id, occurrence_month, notes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id,
      dto.category_id,
      dto.description,
      dto.amount_cents,
      dto.received_date,
      recurrence,
      dto.recurrence_rule_id ?? null,
      dto.occurrence_month ?? null,
      notes,
    );

    const created = this.findById(id);
    if (!created) {
      throw new Error(`Falha ao recuperar rendimento recém-criado com id ${id}`);
    }
    return created;
  }

  findExistingRuleIdsForMonth(occurrenceMonth: string): Set<string> {
    const stmt = this.db.prepare(`
      SELECT recurrence_rule_id
      FROM income
      WHERE recurrence_rule_id IS NOT NULL AND occurrence_month = ?
    `);
    const rows = stmt.all(occurrenceMonth) as Array<{ recurrence_rule_id: string }>;
    return new Set(rows.map((r) => r.recurrence_rule_id));
  }

  findByRuleId(ruleId: string): Income[] {
    const stmt = this.db.prepare(`
      SELECT id, category_id, description, amount_cents, received_date, recurrence,
             recurrence_rule_id, occurrence_month, notes, created_at, updated_at
      FROM income
      WHERE recurrence_rule_id = ?
    `);
    return stmt.all(ruleId) as unknown as Income[];
  }

  deleteByRuleId(ruleId: string): number {
    const stmt = this.db.prepare(`DELETE FROM income WHERE recurrence_rule_id = ?`);
    const info = stmt.run(ruleId) as { changes?: number };
    return info.changes ?? 0;
  }

  update(id: string, dto: UpdateIncomeDTO): Income | null {
    const existing = this.findById(id);
    if (!existing) {
      return null;
    }

    const category_id = dto.category_id ?? existing.category_id;
    const description = dto.description ?? existing.description;
    const amount_cents = dto.amount_cents ?? existing.amount_cents;
    const received_date = dto.received_date ?? existing.received_date;
    const recurrence = dto.recurrence ?? existing.recurrence;
    const notes = dto.notes !== undefined ? dto.notes : existing.notes;

    const stmt = this.db.prepare(`
      UPDATE income
      SET category_id = ?, description = ?, amount_cents = ?, received_date = ?, recurrence = ?, notes = ?, updated_at = datetime('now')
      WHERE id = ?
    `);
    stmt.run(category_id, description, amount_cents, received_date, recurrence, notes, id);

    return this.findById(id);
  }

  delete(id: string): boolean {
    const stmt = this.db.prepare(`
      DELETE FROM income
      WHERE id = ?
    `);
    const info = stmt.run(id) as { changes?: number };
    return (info.changes ?? 0) > 0;
  }
}
