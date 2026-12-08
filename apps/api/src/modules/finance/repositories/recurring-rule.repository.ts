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
  credit_card_id?: string | null;
}

export class RecurringRuleRepository {
  constructor(private readonly db: DatabaseSync) {}

  create(dto: CreateRecurringRuleDTO): RecurringRule {
    const id = dto.id ?? randomUUID();
    const stmt = this.db.prepare(`
      INSERT INTO recurring_rules (
        id, kind, description, amount_cents, category_id, notes,
        frequency, day_of_month, start_date, end_date, is_active, credit_card_id
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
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
      dto.credit_card_id ?? null,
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
             frequency, day_of_month, start_date, end_date, is_active, credit_card_id, created_at, updated_at
      FROM recurring_rules
      WHERE id = ?
    `);
    const row = stmt.get(id) as unknown as RecurringRule | undefined;
    return row ?? null;
  }

  findByCreditCardId(creditCardId: string, kind?: CategoryType): RecurringRule[] {
    const query = kind
      ? `SELECT id, kind, description, amount_cents, category_id, notes,
                frequency, day_of_month, start_date, end_date, is_active, credit_card_id, created_at, updated_at
         FROM recurring_rules
         WHERE credit_card_id = ? AND kind = ?`
      : `SELECT id, kind, description, amount_cents, category_id, notes,
                frequency, day_of_month, start_date, end_date, is_active, credit_card_id, created_at, updated_at
         FROM recurring_rules
         WHERE credit_card_id = ?`;
    const stmt = this.db.prepare(query);
    return (kind ? stmt.all(creditCardId, kind) : stmt.all(creditCardId)) as unknown as RecurringRule[];
  }

  findActiveUpToDate(endOfMonthIso: string, startOfMonthIso: string): RecurringRule[] {
    const stmt = this.db.prepare(`
      SELECT id, kind, description, amount_cents, category_id, notes,
             frequency, day_of_month, start_date, end_date, is_active, credit_card_id, created_at, updated_at
      FROM recurring_rules
      WHERE is_active = 1
        AND start_date <= ?
        AND (end_date IS NULL OR end_date >= ?)
    `);
    return stmt.all(endOfMonthIso, startOfMonthIso) as unknown as RecurringRule[];
  }

  update(
    id: string,
    dto: Partial<
      Pick<
        CreateRecurringRuleDTO,
        'description' | 'amount_cents' | 'day_of_month' | 'start_date' | 'end_date' | 'notes'
      >
    > & { is_active?: number },
  ): RecurringRule | null {
    const existing = this.findById(id);
    if (!existing) return null;
    const stmt = this.db.prepare(`
      UPDATE recurring_rules
      SET description = ?, amount_cents = ?, day_of_month = ?, start_date = ?, end_date = ?, is_active = ?, notes = ?, updated_at = datetime('now')
      WHERE id = ?
    `);
    stmt.run(
      dto.description ?? existing.description,
      dto.amount_cents ?? existing.amount_cents,
      dto.day_of_month ?? existing.day_of_month,
      dto.start_date ?? existing.start_date,
      dto.end_date !== undefined ? dto.end_date : existing.end_date,
      dto.is_active !== undefined ? dto.is_active : existing.is_active,
      dto.notes !== undefined ? dto.notes : existing.notes,
      id,
    );
    return this.findById(id);
  }

  deleteByCreditCardId(creditCardId: string, kind?: CategoryType): number {
    const stmt = kind
      ? this.db.prepare(`DELETE FROM recurring_rules WHERE credit_card_id = ? AND kind = ?`)
      : this.db.prepare(`DELETE FROM recurring_rules WHERE credit_card_id = ?`);
    const res = kind ? stmt.run(creditCardId, kind) : stmt.run(creditCardId);
    return Number(res.changes);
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
