import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import type { Expense } from '../../finance/types/index.js';
import type { CreditCardInvoice, InvoiceStatus } from '../types/index.js';

export interface UpsertInvoiceDTO {
  credit_card_id: string;
  competence_month: string;
  closing_date: string;
  due_date: string;
  status: InvoiceStatus;
  paid_at?: string | null;
  paid_amount_cents?: number | null;
}

const INVOICE_SELECT_COLUMNS =
  'id, user_id, credit_card_id, competence_month, closing_date, due_date, status, paid_at, paid_amount_cents, created_at, updated_at';

export class InvoiceRepository {
  constructor(private readonly db: DatabaseSync) {}

  findByCardAndMonth(
    creditCardId: string,
    competenceMonth: string,
    userId?: string,
  ): CreditCardInvoice | null {
    const stmt =
      userId !== undefined
        ? this.db.prepare(`
      SELECT ${INVOICE_SELECT_COLUMNS}
      FROM credit_card_invoices
      WHERE credit_card_id = ? AND competence_month = ? AND user_id = ?
    `)
        : this.db.prepare(`
      SELECT ${INVOICE_SELECT_COLUMNS}
      FROM credit_card_invoices
      WHERE credit_card_id = ? AND competence_month = ?
    `);
    const result = (
      userId !== undefined
        ? stmt.get(creditCardId, competenceMonth, userId)
        : stmt.get(creditCardId, competenceMonth)
    ) as unknown as CreditCardInvoice | undefined;
    return result ?? null;
  }

  upsert(userId: string, dto: UpsertInvoiceDTO): CreditCardInvoice {
    const existing = this.findByCardAndMonth(dto.credit_card_id, dto.competence_month, userId);
    if (existing) {
      const stmt = this.db.prepare(`
        UPDATE credit_card_invoices
        SET closing_date = ?,
            due_date = ?,
            status = ?,
            paid_at = ?,
            paid_amount_cents = ?,
            updated_at = datetime('now')
        WHERE id = ? AND user_id = ?
      `);
      stmt.run(
        dto.closing_date,
        dto.due_date,
        dto.status,
        dto.paid_at ?? null,
        dto.paid_amount_cents ?? null,
        existing.id,
        userId,
      );
      const updated = this.findByCardAndMonth(dto.credit_card_id, dto.competence_month, userId);
      if (!updated) {
        throw new Error('Falha ao atualizar fatura');
      }
      return updated;
    }

    const id = randomUUID();
    const stmt = this.db.prepare(`
      INSERT INTO credit_card_invoices (id, user_id, credit_card_id, competence_month, closing_date, due_date, status, paid_at, paid_amount_cents)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id,
      userId,
      dto.credit_card_id,
      dto.competence_month,
      dto.closing_date,
      dto.due_date,
      dto.status,
      dto.paid_at ?? null,
      dto.paid_amount_cents ?? null,
    );

    const created = this.findByCardAndMonth(dto.credit_card_id, dto.competence_month, userId);
    if (!created) {
      throw new Error('Falha ao recuperar fatura recém-criada');
    }
    return created;
  }

  listExpensesForInvoice(
    userId: string,
    creditCardId: string,
    competenceMonth: string,
  ): Expense[] {
    const stmt = this.db.prepare(`
      SELECT id, user_id, category_id, description, amount_cents, expense_date, due_date, payment_status,
             recurrence, recurrence_rule_id, occurrence_month, notes, credit_card_id, invoice_month, installment_group_id,
             installment_number, installment_total, created_at, updated_at
      FROM expenses
      WHERE user_id = ? AND credit_card_id = ? AND invoice_month = ?
      ORDER BY expense_date DESC, created_at DESC
    `);
    return stmt.all(userId, creditCardId, competenceMonth) as unknown as Expense[];
  }

  sumExpensesForInvoice(
    userId: string,
    creditCardId: string,
    competenceMonth: string,
  ): number {
    const stmt = this.db.prepare(`
      SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM expenses
      WHERE user_id = ? AND credit_card_id = ? AND invoice_month = ?
    `);
    const result = stmt.get(userId, creditCardId, competenceMonth) as
      | { total_cents: number }
      | undefined;
    return result?.total_cents ?? 0;
  }

  sumVrIncomesUpToDate(userId: string, creditCardId: string, upToDate: string): number {
    const stmt = this.db.prepare(`
      SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM income
      WHERE user_id = ? AND credit_card_id = ? AND received_date <= ?
    `);
    const result = stmt.get(userId, creditCardId, upToDate) as
      | { total_cents: number }
      | undefined;
    return result?.total_cents ?? 0;
  }

  sumVrIncomesUpToMonth(userId: string, creditCardId: string, upToMonth: string): number {
    const stmt = this.db.prepare(`
      SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM income
      WHERE user_id = ? AND credit_card_id = ? AND substr(received_date, 1, 7) <= ?
    `);
    const result = stmt.get(userId, creditCardId, upToMonth) as
      | { total_cents: number }
      | undefined;
    return result?.total_cents ?? 0;
  }

  sumVrExpensesUpToMonth(userId: string, creditCardId: string, upToMonth: string): number {
    const stmt = this.db.prepare(`
      SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM expenses
      WHERE user_id = ? AND credit_card_id = ? AND invoice_month <= ?
    `);
    const result = stmt.get(userId, creditCardId, upToMonth) as
      | { total_cents: number }
      | undefined;
    return result?.total_cents ?? 0;
  }

  sumPendingByCard(
    userId: string,
    creditCardId: string,
    currentInvoiceMonth?: string,
  ): number {
    if (!currentInvoiceMonth) {
      const stmt = this.db.prepare(`
        SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
        FROM expenses
        WHERE user_id = ? AND credit_card_id = ? AND payment_status = 'pending'
      `);
      const result = stmt.get(userId, creditCardId) as { total_cents: number } | undefined;
      return result?.total_cents ?? 0;
    }

    const stmt = this.db.prepare(`
      SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM expenses
      WHERE user_id = ?
        AND credit_card_id = ?
        AND payment_status = 'pending'
        AND (
          recurrence_rule_id IS NULL
          OR installment_group_id IS NOT NULL
          OR invoice_month <= ?
        )
    `);
    const result = stmt.get(userId, creditCardId, currentInvoiceMonth) as
      | { total_cents: number }
      | undefined;
    return result?.total_cents ?? 0;
  }

  listPendingByCard(
    userId: string,
    creditCardId: string,
    currentInvoiceMonth?: string,
  ): Expense[] {
    const columns = `id, user_id, category_id, description, amount_cents, expense_date, due_date, payment_status,
             recurrence, recurrence_rule_id, occurrence_month, notes, credit_card_id, invoice_month, installment_group_id,
             installment_number, installment_total, created_at, updated_at`;

    if (!currentInvoiceMonth) {
      const stmt = this.db.prepare(`
        SELECT ${columns}
        FROM expenses
        WHERE user_id = ? AND credit_card_id = ? AND payment_status = 'pending'
        ORDER BY invoice_month ASC, expense_date ASC, created_at ASC
      `);
      return stmt.all(userId, creditCardId) as unknown as Expense[];
    }

    const stmt = this.db.prepare(`
      SELECT ${columns}
      FROM expenses
      WHERE user_id = ?
        AND credit_card_id = ?
        AND payment_status = 'pending'
        AND (
          recurrence_rule_id IS NULL
          OR installment_group_id IS NOT NULL
          OR invoice_month <= ?
        )
      ORDER BY invoice_month ASC, expense_date ASC, created_at ASC
    `);
    return stmt.all(userId, creditCardId, currentInvoiceMonth) as unknown as Expense[];
  }

  listPendingByCardAndMonths(
    userId: string,
    creditCardId: string,
    invoiceMonths: string[],
  ): Expense[] {
    if (invoiceMonths.length === 0) {
      return [];
    }

    const columns = `id, user_id, category_id, description, amount_cents, expense_date, due_date, payment_status,
             recurrence, recurrence_rule_id, occurrence_month, notes, credit_card_id, invoice_month, installment_group_id,
             installment_number, installment_total, created_at, updated_at`;
    const placeholders = invoiceMonths.map(() => '?').join(', ');

    const stmt = this.db.prepare(`
      SELECT ${columns}
      FROM expenses
      WHERE user_id = ?
        AND credit_card_id = ?
        AND payment_status = 'pending'
        AND invoice_month IN (${placeholders})
      ORDER BY invoice_month ASC, expense_date ASC, created_at ASC
    `);
    return stmt.all(userId, creditCardId, ...invoiceMonths) as unknown as Expense[];
  }

  sumAllPendingCreditCardExpenses(userId?: string): number {
    const stmt =
      userId !== undefined
        ? this.db.prepare(`
      SELECT COALESCE(SUM(e.amount_cents), 0) AS total_cents
      FROM expenses e
      INNER JOIN credit_cards cc ON cc.id = e.credit_card_id AND cc.user_id = e.user_id
      WHERE e.user_id = ? AND e.credit_card_id IS NOT NULL AND cc.brand != 'vr' AND e.payment_status = 'pending'
    `)
        : this.db.prepare(`
      SELECT COALESCE(SUM(e.amount_cents), 0) AS total_cents
      FROM expenses e
      INNER JOIN credit_cards cc ON cc.id = e.credit_card_id
      WHERE e.credit_card_id IS NOT NULL AND cc.brand != 'vr' AND e.payment_status = 'pending'
    `);
    const result = (userId !== undefined ? stmt.get(userId) : stmt.get()) as
      | { total_cents: number }
      | undefined;
    return result?.total_cents ?? 0;
  }

  listDistinctPendingMonthsByCard(
    userId: string,
    creditCardId: string,
  ): Array<{ invoice_month: string; total_cents: number }> {
    const stmt = this.db.prepare(`
      SELECT invoice_month, COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM expenses
      WHERE user_id = ? AND credit_card_id = ? AND invoice_month IS NOT NULL AND payment_status = 'pending'
      GROUP BY invoice_month
      ORDER BY invoice_month ASC
    `);
    return stmt.all(userId, creditCardId) as unknown as Array<{
      invoice_month: string;
      total_cents: number;
    }>;
  }

  updateExpensesPaymentStatus(
    userId: string,
    creditCardId: string,
    competenceMonth: string,
    paymentStatus: 'paid' | 'pending',
  ): void {
    const stmt = this.db.prepare(`
      UPDATE expenses
      SET payment_status = ?, updated_at = datetime('now')
      WHERE user_id = ? AND credit_card_id = ? AND invoice_month = ?
    `);
    stmt.run(paymentStatus, userId, creditCardId, competenceMonth);
  }
}
