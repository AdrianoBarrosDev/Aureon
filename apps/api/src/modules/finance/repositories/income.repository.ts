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
  credit_card_id?: string | null;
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

const INCOME_SELECT_COLUMNS = `id, user_id, category_id, description, amount_cents, received_date, recurrence,
             recurrence_rule_id, occurrence_month, credit_card_id, notes, created_at, updated_at`;

export class IncomeRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(userId: string): Income[];
  /** @deprecated Legacy overload until DashboardService migrates to userId in Task 5 */
  findAll(): Income[];
  findAll(userId?: string): Income[] {
    const stmt = userId
      ? this.db.prepare(`
        SELECT ${INCOME_SELECT_COLUMNS}
        FROM income
        WHERE user_id = ?
        ORDER BY received_date DESC, created_at DESC
      `)
      : this.db.prepare(`
        SELECT ${INCOME_SELECT_COLUMNS}
        FROM income
        ORDER BY received_date DESC, created_at DESC
      `);
    return (userId ? stmt.all(userId) : stmt.all()) as unknown as Income[];
  }

  findById(userId: string, id: string): Income | null {
    const stmt = this.db.prepare(`
      SELECT ${INCOME_SELECT_COLUMNS}
      FROM income
      WHERE id = ? AND user_id = ?
    `);
    const result = stmt.get(id, userId) as unknown as Income | undefined;
    return result ?? null;
  }

  findByPeriod(
    userId: string,
    startDate?: string,
    endDate?: string,
    categoryId?: string,
  ): Income[] {
    const conditions: string[] = ['user_id = ?'];
    const params: (string | number)[] = [userId];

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

    const query = `
      SELECT ${INCOME_SELECT_COLUMNS}
      FROM income
      WHERE ${conditions.join(' AND ')}
      ORDER BY received_date DESC, created_at DESC
    `;

    const stmt = this.db.prepare(query);
    return stmt.all(...params) as unknown as Income[];
  }

  sumByPeriod(
    userId: string,
    startDate?: string,
    endDate?: string,
    categoryId?: string,
  ): number {
    const conditions: string[] = ['user_id = ?'];
    const params: (string | number)[] = [userId];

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

    const query = `
      SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM income
      WHERE ${conditions.join(' AND ')}
    `;

    const stmt = this.db.prepare(query);
    const result = stmt.get(...params) as { total_cents: number } | undefined;
    return result?.total_cents ?? 0;
  }

  create(userId: string, dto: CreateIncomeDTO): Income {
    const id = dto.id ?? randomUUID();
    const recurrence = dto.recurrence ?? 'none';
    const notes = dto.notes ?? null;

    const stmt = this.db.prepare(`
      INSERT INTO income (
        id, user_id, category_id, description, amount_cents, received_date, recurrence,
        recurrence_rule_id, occurrence_month, credit_card_id, notes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id,
      userId,
      dto.category_id,
      dto.description,
      dto.amount_cents,
      dto.received_date,
      recurrence,
      dto.recurrence_rule_id ?? null,
      dto.occurrence_month ?? null,
      dto.credit_card_id ?? null,
      notes,
    );

    const created = this.findById(userId, id);
    if (!created) {
      throw new Error(`Falha ao recuperar rendimento recém-criado com id ${id}`);
    }
    return created;
  }

  findExistingRuleIdsForMonth(userId: string, occurrenceMonth: string): Set<string> {
    const stmt = this.db.prepare(`
      SELECT recurrence_rule_id
      FROM income
      WHERE user_id = ? AND recurrence_rule_id IS NOT NULL AND occurrence_month = ?
    `);
    const rows = stmt.all(userId, occurrenceMonth) as Array<{ recurrence_rule_id: string }>;
    return new Set(rows.map((r) => r.recurrence_rule_id));
  }

  findByMonthWithRule(userId: string, occurrenceMonth: string): Map<string, Income>;
  /** @deprecated Legacy overload until CreditCardService migrates to userId in Task 4 */
  findByMonthWithRule(occurrenceMonth: string): Map<string, Income>;
  findByMonthWithRule(arg1: string, arg2?: string): Map<string, Income> {
    const stmt =
      arg2 !== undefined
        ? this.db.prepare(`
          SELECT ${INCOME_SELECT_COLUMNS}
          FROM income
          WHERE user_id = ? AND recurrence_rule_id IS NOT NULL AND occurrence_month = ?
        `)
        : this.db.prepare(`
          SELECT ${INCOME_SELECT_COLUMNS}
          FROM income
          WHERE recurrence_rule_id IS NOT NULL AND occurrence_month = ?
        `);
    const rows = (arg2 !== undefined ? stmt.all(arg1, arg2) : stmt.all(arg1)) as unknown as Income[];
    const map = new Map<string, Income>();
    for (const row of rows) {
      if (row.recurrence_rule_id) {
        map.set(row.recurrence_rule_id, row);
      }
    }
    return map;
  }

  findDueWithoutCash(userId: string, referenceDate: string): Income[];
  /** @deprecated Legacy overload until CreditCardService migrates to userId in Task 4 */
  findDueWithoutCash(referenceDate: string): Income[];
  findDueWithoutCash(arg1: string, arg2?: string): Income[] {
    const stmt =
      arg2 !== undefined
        ? this.db.prepare(`
          SELECT i.id, i.user_id, i.category_id, i.description, i.amount_cents, i.received_date, i.recurrence,
                 i.recurrence_rule_id, i.occurrence_month, i.credit_card_id, i.notes, i.created_at, i.updated_at
          FROM income i
          LEFT JOIN cash_transactions ct
            ON ct.reference_type = 'income' AND ct.reference_id = i.id AND ct.user_id = i.user_id
          WHERE i.user_id = ?
            AND i.recurrence_rule_id IS NOT NULL
            AND i.credit_card_id IS NULL
            AND i.received_date <= ?
            AND ct.id IS NULL
        `)
        : this.db.prepare(`
          SELECT i.id, i.user_id, i.category_id, i.description, i.amount_cents, i.received_date, i.recurrence,
                 i.recurrence_rule_id, i.occurrence_month, i.credit_card_id, i.notes, i.created_at, i.updated_at
          FROM income i
          LEFT JOIN cash_transactions ct
            ON ct.reference_type = 'income' AND ct.reference_id = i.id
          WHERE i.recurrence_rule_id IS NOT NULL
            AND i.credit_card_id IS NULL
            AND i.received_date <= ?
            AND ct.id IS NULL
        `);
    return (arg2 !== undefined ? stmt.all(arg1, arg2) : stmt.all(arg1)) as unknown as Income[];
  }

  findByRuleId(userId: string, ruleId: string): Income[] {
    const stmt = this.db.prepare(`
      SELECT ${INCOME_SELECT_COLUMNS}
      FROM income
      WHERE user_id = ? AND recurrence_rule_id = ?
    `);
    return stmt.all(userId, ruleId) as unknown as Income[];
  }

  deleteByRuleId(userId: string, ruleId: string): number {
    const stmt = this.db.prepare(`DELETE FROM income WHERE user_id = ? AND recurrence_rule_id = ?`);
    const info = stmt.run(userId, ruleId) as { changes?: number };
    return info.changes ?? 0;
  }

  update(userId: string, id: string, dto: UpdateIncomeDTO): Income | null;
  /** @deprecated Legacy overload until CreditCardService migrates to userId in Task 4 */
  update(id: string, dto: UpdateIncomeDTO): Income | null;
  update(arg1: string, arg2: string | UpdateIncomeDTO, arg3?: UpdateIncomeDTO): Income | null {
    if (typeof arg2 !== 'string') {
      const id = arg1;
      const dto = arg2;
      const row = this.db
        .prepare(`SELECT ${INCOME_SELECT_COLUMNS} FROM income WHERE id = ?`)
        .get(id) as unknown as Income | undefined;
      if (!row) return null;

      this.db
        .prepare(`
          UPDATE income
          SET category_id = ?, description = ?, amount_cents = ?, received_date = ?, recurrence = ?, notes = ?, updated_at = datetime('now')
          WHERE id = ?
        `)
        .run(
          dto.category_id ?? row.category_id,
          dto.description ?? row.description,
          dto.amount_cents ?? row.amount_cents,
          dto.received_date ?? row.received_date,
          dto.recurrence ?? row.recurrence,
          dto.notes !== undefined ? dto.notes : row.notes,
          id,
        );
      return (
        (this.db
          .prepare(`SELECT ${INCOME_SELECT_COLUMNS} FROM income WHERE id = ?`)
          .get(id) as unknown as Income | undefined) ?? null
      );
    }

    const userId = arg1;
    const id = arg2;
    const dto = arg3!;
    const existing = this.findById(userId, id);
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
      WHERE id = ? AND user_id = ?
    `);
    stmt.run(category_id, description, amount_cents, received_date, recurrence, notes, id, userId);

    return this.findById(userId, id);
  }

  delete(userId: string, id: string): boolean {
    const stmt = this.db.prepare(`
      DELETE FROM income
      WHERE id = ? AND user_id = ?
    `);
    const info = stmt.run(id, userId) as { changes?: number };
    return (info.changes ?? 0) > 0;
  }
}
