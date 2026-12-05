import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { CategoryType, RecurringRule } from '../types/index.js';

export interface CreateRecurringRuleDTO {
  id?: string;
  kind: CategoryType;
  description: string;
  amount_cents: number;
  category_id: string;
  notes?: string | null;
  frequency: 'monthly' | 'yearly';
  day_of_month: number;
  start_date: string;
  end_date?: string | null;
}

export class RecurringRuleRepository {
  constructor(private readonly db: DatabaseSync) {}

  create(dto: CreateRecurringRuleDTO): RecurringRule {
    const id = dto.id ?? randomUUID();
    const stmt = this.db.prepare(`
      INSERT INTO recurring_rules (
        id, kind, description, amount_cents, category_id, notes,
        frequency, day_of_month, start_date, end_date, is_active
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    stmt.run(
      id,
      dto.kind,
      dto.description,
      dto.amount_cents,
      dto.category_id,
      dto.notes ?? null,
      dto.frequency,
      dto.day_of_month,
      dto.start_date,
      dto.end_date ?? null,
    );

    const created = this.findById(id);
    if (!created) {
      throw new Error('Falha ao criar regra de recorrência');
    }
    return created;
  }

  findById(id: string): RecurringRule | null {
    const stmt = this.db.prepare(`
      SELECT id, kind, description, amount_cents, category_id, notes,
             frequency, day_of_month, start_date, end_date, is_active, created_at, updated_at
      FROM recurring_rules
      WHERE id = ?
    `);
    const row = stmt.get(id) as unknown as RecurringRule | undefined;
    return row ?? null;
  }

  findActiveUpToDate(endOfMonthIso: string, startOfMonthIso: string): RecurringRule[] {
    const stmt = this.db.prepare(`
      SELECT id, kind, description, amount_cents, category_id, notes,
             frequency, day_of_month, start_date, end_date, is_active, created_at, updated_at
      FROM recurring_rules
      WHERE is_active = 1
        AND start_date <= ?
        AND (end_date IS NULL OR end_date >= ?)
    `);
    return stmt.all(endOfMonthIso, startOfMonthIso) as unknown as RecurringRule[];
  }

  findExcludedRuleIdsForMonth(occurrenceMonth: string): Set<string> {
    const stmt = this.db.prepare(`
      SELECT rule_id
      FROM recurring_exclusions
      WHERE occurrence_month = ?
    `);
    const rows = stmt.all(occurrenceMonth) as Array<{ rule_id: string }>;
    return new Set(rows.map((r) => r.rule_id));
  }

  addExclusion(ruleId: string, occurrenceMonth: string): void {
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO recurring_exclusions (rule_id, occurrence_month)
      VALUES (?, ?)
    `);
    stmt.run(ruleId, occurrenceMonth);
  }

  deleteById(id: string): boolean {
    const stmt = this.db.prepare(`DELETE FROM recurring_rules WHERE id = ?`);
    const res = stmt.run(id);
    return Number(res.changes) > 0;
  }
}
