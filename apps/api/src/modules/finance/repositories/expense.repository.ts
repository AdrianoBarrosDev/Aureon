import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import type { Expense, RecurrenceType, PaymentStatus } from '../types/index.js';

export interface CreateExpenseDTO {
  id?: string;
  category_id: string;
  description: string;
  amount_cents: number;
  expense_date: string;
  due_date?: string | null;
  payment_status?: PaymentStatus;
  recurrence?: RecurrenceType;
  recurrence_rule_id?: string | null;
  occurrence_month?: string | null;
  notes?: string | null;
  credit_card_id?: string | null;
  invoice_month?: string | null;
  installment_group_id?: string | null;
  installment_number?: number | null;
  installment_total?: number | null;
  installments?: number;
}

export interface UpdateExpenseDTO {
  category_id?: string;
  description?: string;
  amount_cents?: number;
  expense_date?: string;
  due_date?: string | null;
  payment_status?: PaymentStatus;
  recurrence?: RecurrenceType;
  recurrence_rule_id?: string | null;
  occurrence_month?: string | null;
  notes?: string | null;
  credit_card_id?: string | null;
  invoice_month?: string | null;
}

export interface ExpenseFilterOptions {
  startDate?: string;
  endDate?: string;
  categoryId?: string;
  paymentStatus?: PaymentStatus;
}

const EXPENSE_SELECT_COLUMNS = `id, user_id, category_id, description, amount_cents, expense_date, due_date, payment_status, recurrence,
             recurrence_rule_id, occurrence_month, notes,
             credit_card_id, invoice_month, installment_group_id, installment_number, installment_total, created_at, updated_at`;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export class ExpenseRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(userId: string): Expense[];
  /** @deprecated Legacy overload until DashboardService migrates to userId in Task 5 */
  findAll(): Expense[];
  findAll(userId?: string): Expense[] {
    const stmt = userId
      ? this.db.prepare(`
        SELECT ${EXPENSE_SELECT_COLUMNS}
        FROM expenses
        WHERE user_id = ?
        ORDER BY expense_date DESC, created_at DESC
      `)
      : this.db.prepare(`
        SELECT ${EXPENSE_SELECT_COLUMNS}
        FROM expenses
        ORDER BY expense_date DESC, created_at DESC
      `);
    return (userId ? stmt.all(userId) : stmt.all()) as unknown as Expense[];
  }

  findById(userId: string, id: string): Expense | null {
    const stmt = this.db.prepare(`
      SELECT ${EXPENSE_SELECT_COLUMNS}
      FROM expenses
      WHERE id = ? AND user_id = ?
    `);
    const result = stmt.get(id, userId) as unknown as Expense | undefined;
    return result ?? null;
  }

  findByPeriod(
    userId: string,
    startDate?: string,
    endDate?: string,
    categoryId?: string,
    paymentStatus?: PaymentStatus,
  ): Expense[];
  /** @deprecated Legacy overload until DashboardService migrates to userId in Task 5 */
  findByPeriod(
    startDate?: string,
    endDate?: string,
    categoryId?: string,
    paymentStatus?: PaymentStatus,
  ): Expense[];
  findByPeriod(
    arg1?: string,
    arg2?: string,
    arg3?: string,
    arg4?: string | PaymentStatus,
    arg5?: PaymentStatus,
  ): Expense[] {
    const hasUserId = typeof arg1 === 'string' && !ISO_DATE_RE.test(arg1);
    const userId = hasUserId ? arg1 : undefined;
    const startDate = hasUserId ? arg2 : arg1;
    const endDate = hasUserId ? arg3 : arg2;
    const categoryId = hasUserId ? arg4 : arg3;
    const paymentStatus = hasUserId ? arg5 : (arg4 as PaymentStatus | undefined);

    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (userId) {
      conditions.push('user_id = ?');
      params.push(userId);
    }
    if (startDate) {
      conditions.push('expense_date >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('expense_date <= ?');
      params.push(endDate);
    }
    if (categoryId) {
      conditions.push('category_id = ?');
      params.push(categoryId);
    }
    if (paymentStatus) {
      conditions.push('payment_status = ?');
      params.push(paymentStatus);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const query = `
      SELECT ${EXPENSE_SELECT_COLUMNS}
      FROM expenses
      ${whereClause}
      ORDER BY expense_date DESC, created_at DESC
    `;

    const stmt = this.db.prepare(query);
    return stmt.all(...params) as unknown as Expense[];
  }

  sumByPeriod(
    userId: string,
    startDate?: string,
    endDate?: string,
    categoryId?: string,
    paymentStatus?: PaymentStatus,
  ): number {
    const conditions: string[] = ['user_id = ?'];
    const params: (string | number)[] = [userId];

    if (startDate) {
      conditions.push('expense_date >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('expense_date <= ?');
      params.push(endDate);
    }
    if (categoryId) {
      conditions.push('category_id = ?');
      params.push(categoryId);
    }
    if (paymentStatus) {
      conditions.push('payment_status = ?');
      params.push(paymentStatus);
    }

    const query = `
      SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM expenses
      WHERE ${conditions.join(' AND ')}
    `;

    const stmt = this.db.prepare(query);
    const result = stmt.get(...params) as { total_cents: number } | undefined;
    return result?.total_cents ?? 0;
  }

  create(userId: string, dto: CreateExpenseDTO): Expense {
    const id = dto.id ?? randomUUID();
    const dueDate = dto.due_date ?? null;
    const paymentStatus = dto.payment_status ?? 'paid';
    const recurrence = dto.recurrence ?? 'none';
    const notes = dto.notes ?? null;

    const stmt = this.db.prepare(`
      INSERT INTO expenses (
        id, user_id, category_id, description, amount_cents, expense_date, due_date, payment_status, recurrence,
        recurrence_rule_id, occurrence_month, notes,
        credit_card_id, invoice_month, installment_group_id, installment_number, installment_total
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id,
      userId,
      dto.category_id,
      dto.description,
      dto.amount_cents,
      dto.expense_date,
      dueDate,
      paymentStatus,
      recurrence,
      dto.recurrence_rule_id ?? null,
      dto.occurrence_month ?? null,
      notes,
      dto.credit_card_id ?? null,
      dto.invoice_month ?? null,
      dto.installment_group_id ?? null,
      dto.installment_number ?? null,
      dto.installment_total ?? null,
    );

    const created = this.findById(userId, id);
    if (!created) {
      throw new Error(`Falha ao recuperar despesa recém-criada com id ${id}`);
    }
    return created;
  }

  update(userId: string, id: string, dto: UpdateExpenseDTO): Expense | null {
    const existing = this.findById(userId, id);
    if (!existing) {
      return null;
    }

    const category_id = dto.category_id ?? existing.category_id;
    const description = dto.description ?? existing.description;
    const amount_cents = dto.amount_cents ?? existing.amount_cents;
    const expense_date = dto.expense_date ?? existing.expense_date;
    const due_date = dto.due_date !== undefined ? dto.due_date : existing.due_date;
    const payment_status = dto.payment_status ?? existing.payment_status;
    const recurrence = dto.recurrence ?? existing.recurrence;
    const notes = dto.notes !== undefined ? dto.notes : existing.notes;
    const credit_card_id =
      dto.credit_card_id !== undefined ? dto.credit_card_id : existing.credit_card_id;
    const invoice_month =
      dto.invoice_month !== undefined ? dto.invoice_month : existing.invoice_month;

    const stmt = this.db.prepare(`
      UPDATE expenses
      SET category_id = ?, description = ?, amount_cents = ?, expense_date = ?, due_date = ?, payment_status = ?, recurrence = ?, notes = ?,
          credit_card_id = ?, invoice_month = ?, updated_at = datetime('now')
      WHERE id = ? AND user_id = ?
    `);
    stmt.run(
      category_id,
      description,
      amount_cents,
      expense_date,
      due_date,
      payment_status,
      recurrence,
      notes,
      credit_card_id,
      invoice_month,
      id,
      userId,
    );

    return this.findById(userId, id);
  }

  findExistingRuleIdsForMonth(userId: string, occurrenceMonth: string): Set<string> {
    const stmt = this.db.prepare(`
      SELECT recurrence_rule_id
      FROM expenses
      WHERE user_id = ? AND recurrence_rule_id IS NOT NULL AND occurrence_month = ?
    `);
    const rows = stmt.all(userId, occurrenceMonth) as Array<{ recurrence_rule_id: string }>;
    return new Set(rows.map((r) => r.recurrence_rule_id));
  }

  findByMonthWithRule(userId: string, occurrenceMonth: string): Map<string, Expense>;
  /** @deprecated Legacy overload until CreditCardService migrates to userId in Task 4 */
  findByMonthWithRule(occurrenceMonth: string): Map<string, Expense>;
  findByMonthWithRule(arg1: string, arg2?: string): Map<string, Expense> {
    const stmt =
      arg2 !== undefined
        ? this.db.prepare(`
          SELECT ${EXPENSE_SELECT_COLUMNS}
          FROM expenses
          WHERE user_id = ? AND recurrence_rule_id IS NOT NULL AND occurrence_month = ?
        `)
        : this.db.prepare(`
          SELECT ${EXPENSE_SELECT_COLUMNS}
          FROM expenses
          WHERE recurrence_rule_id IS NOT NULL AND occurrence_month = ?
        `);
    const rows = (arg2 !== undefined ? stmt.all(arg1, arg2) : stmt.all(arg1)) as unknown as Expense[];
    const map = new Map<string, Expense>();
    for (const row of rows) {
      if (row.recurrence_rule_id) {
        map.set(row.recurrence_rule_id, row);
      }
    }
    return map;
  }

  findByRuleId(userId: string, ruleId: string): Expense[] {
    const stmt = this.db.prepare(`
      SELECT ${EXPENSE_SELECT_COLUMNS}
      FROM expenses
      WHERE user_id = ? AND recurrence_rule_id = ?
    `);
    return stmt.all(userId, ruleId) as unknown as Expense[];
  }

  deleteByRuleId(userId: string, ruleId: string): number {
    const stmt = this.db.prepare(`DELETE FROM expenses WHERE user_id = ? AND recurrence_rule_id = ?`);
    const info = stmt.run(userId, ruleId) as { changes?: number };
    return info.changes ?? 0;
  }

  delete(userId: string, id: string): boolean {
    const stmt = this.db.prepare(`
      DELETE FROM expenses
      WHERE id = ? AND user_id = ?
    `);
    const info = stmt.run(id, userId) as { changes?: number };
    return (info.changes ?? 0) > 0;
  }
}
