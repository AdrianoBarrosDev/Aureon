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

export class InvoiceRepository {
  constructor(private readonly db: DatabaseSync) {}

  findByCardAndMonth(creditCardId: string, competenceMonth: string): CreditCardInvoice | null {
    const stmt = this.db.prepare(`
      SELECT id, credit_card_id, competence_month, closing_date, due_date, status, paid_at, paid_amount_cents, created_at, updated_at
      FROM credit_card_invoices
      WHERE credit_card_id = ? AND competence_month = ?
    `);
    const result = stmt.get(creditCardId, competenceMonth) as unknown as CreditCardInvoice | undefined;
    return result ?? null;
  }

  upsert(dto: UpsertInvoiceDTO): CreditCardInvoice {
    const existing = this.findByCardAndMonth(dto.credit_card_id, dto.competence_month);
    if (existing) {
      const stmt = this.db.prepare(`
        UPDATE credit_card_invoices
        SET closing_date = ?,
            due_date = ?,
            status = ?,
            paid_at = ?,
            paid_amount_cents = ?,
            updated_at = datetime('now')
        WHERE id = ?
      `);
      stmt.run(
        dto.closing_date,
        dto.due_date,
        dto.status,
        dto.paid_at ?? null,
        dto.paid_amount_cents ?? null,
        existing.id,
      );
      const updated = this.findByCardAndMonth(dto.credit_card_id, dto.competence_month);
      if (!updated) {
        throw new Error('Falha ao atualizar fatura');
      }
      return updated;
    }

    const id = randomUUID();
    const stmt = this.db.prepare(`
      INSERT INTO credit_card_invoices (id, credit_card_id, competence_month, closing_date, due_date, status, paid_at, paid_amount_cents)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id,
      dto.credit_card_id,
      dto.competence_month,
      dto.closing_date,
      dto.due_date,
      dto.status,
      dto.paid_at ?? null,
      dto.paid_amount_cents ?? null,
    );

    const created = this.findByCardAndMonth(dto.credit_card_id, dto.competence_month);
    if (!created) {
      throw new Error('Falha ao recuperar fatura recém-criada');
    }
    return created;
  }

  listExpensesForInvoice(creditCardId: string, competenceMonth: string): Expense[] {
    const stmt = this.db.prepare(`
      SELECT id, category_id, description, amount_cents, expense_date, due_date, payment_status,
             recurrence, recurrence_rule_id, occurrence_month, notes, credit_card_id, invoice_month, installment_group_id,
             installment_number, installment_total, created_at, updated_at
      FROM expenses
      WHERE credit_card_id = ? AND invoice_month = ?
      ORDER BY expense_date DESC, created_at DESC
    `);
    return stmt.all(creditCardId, competenceMonth) as unknown as Expense[];
  }

  sumExpensesForInvoice(creditCardId: string, competenceMonth: string): number {
    const stmt = this.db.prepare(`
      SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM expenses
      WHERE credit_card_id = ? AND invoice_month = ?
    `);
    const result = stmt.get(creditCardId, competenceMonth) as { total_cents: number } | undefined;
    return result?.total_cents ?? 0;
  }

  sumVrIncomesUpToDate(creditCardId: string, upToDate: string): number {
    const stmt = this.db.prepare(`
      SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM income
      WHERE credit_card_id = ? AND received_date <= ?
    `);
    const result = stmt.get(creditCardId, upToDate) as { total_cents: number } | undefined;
    return result?.total_cents ?? 0;
  }

  sumVrIncomesUpToMonth(creditCardId: string, upToMonth: string): number {
    const stmt = this.db.prepare(`
      SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM income
      WHERE credit_card_id = ? AND substr(received_date, 1, 7) <= ?
    `);
    const result = stmt.get(creditCardId, upToMonth) as { total_cents: number } | undefined;
    return result?.total_cents ?? 0;
  }

  sumVrExpensesUpToMonth(creditCardId: string, upToMonth: string): number {
    const stmt = this.db.prepare(`
      SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM expenses
      WHERE credit_card_id = ? AND invoice_month <= ?
    `);
    const result = stmt.get(creditCardId, upToMonth) as { total_cents: number } | undefined;
    return result?.total_cents ?? 0;
  }

  sumPendingByCard(creditCardId: string, currentInvoiceMonth?: string): number {
    if (!currentInvoiceMonth) {
      const stmt = this.db.prepare(`
        SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
        FROM expenses
        WHERE credit_card_id = ? AND payment_status = 'pending'
      `);
      const result = stmt.get(creditCardId) as { total_cents: number } | undefined;
      return result?.total_cents ?? 0;
    }

    const stmt = this.db.prepare(`
      SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM expenses
      WHERE credit_card_id = ?
        AND payment_status = 'pending'
        AND (
          recurrence_rule_id IS NULL
          OR installment_group_id IS NOT NULL
          OR invoice_month <= ?
        )
    `);
    const result = stmt.get(creditCardId, currentInvoiceMonth) as
      | { total_cents: number }
      | undefined;
    return result?.total_cents ?? 0;
  }

  sumAllPendingCreditCardExpenses(): number {
    const stmt = this.db.prepare(`
      SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM expenses
      WHERE credit_card_id IS NOT NULL AND payment_status = 'pending'
    `);
    const result = stmt.get() as { total_cents: number } | undefined;
    return result?.total_cents ?? 0;
  }

  listDistinctPendingMonthsByCard(creditCardId: string): Array<{ invoice_month: string; total_cents: number }> {
    const stmt = this.db.prepare(`
      SELECT invoice_month, COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM expenses
      WHERE credit_card_id = ? AND invoice_month IS NOT NULL AND payment_status = 'pending'
      GROUP BY invoice_month
      ORDER BY invoice_month ASC
    `);
    return stmt.all(creditCardId) as unknown as Array<{ invoice_month: string; total_cents: number }>;
  }

  updateExpensesPaymentStatus(
    creditCardId: string,
    competenceMonth: string,
    paymentStatus: 'paid' | 'pending',
  ): void {
    const stmt = this.db.prepare(`
      UPDATE expenses
      SET payment_status = ?, updated_at = datetime('now')
      WHERE credit_card_id = ? AND invoice_month = ?
    `);
    stmt.run(paymentStatus, creditCardId, competenceMonth);
  }
}
