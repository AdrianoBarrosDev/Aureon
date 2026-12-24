import { randomUUID } from 'node:crypto';
import type { CreditCardInvoice as PrismaInvoice } from '@prisma/client';
import {
  parseNullableDateOnly,
  prisma,
  toIsoString,
  toNullableDateOnlyString,
  type DbClient,
} from '../../../database/prisma.js';
import { mapExpense } from '../../finance/repositories/expense.repository.js';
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

function mapInvoice(row: PrismaInvoice): CreditCardInvoice {
  return {
    id: row.id,
    user_id: row.user_id,
    credit_card_id: row.credit_card_id,
    competence_month: row.competence_month,
    closing_date: row.closing_date,
    due_date: row.due_date,
    status: row.status as InvoiceStatus,
    paid_at: toNullableDateOnlyString(row.paid_at),
    paid_amount_cents: row.paid_amount_cents,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
}

export class InvoiceRepository {
  constructor(private readonly db: DbClient = prisma) {}

  private client(tx?: DbClient): DbClient {
    return tx ?? this.db;
  }

  async findByCardAndMonth(
    creditCardId: string,
    competenceMonth: string,
    userId?: string,
    tx?: DbClient,
  ): Promise<CreditCardInvoice | null> {
    const row = await this.client(tx).creditCardInvoice.findFirst({
      where: {
        credit_card_id: creditCardId,
        competence_month: competenceMonth,
        ...(userId !== undefined ? { user_id: userId } : {}),
      },
    });
    return row ? mapInvoice(row) : null;
  }

  async upsert(
    userId: string,
    dto: UpsertInvoiceDTO,
    tx?: DbClient,
  ): Promise<CreditCardInvoice> {
    const database = this.client(tx);
    const existing = await this.findByCardAndMonth(
      dto.credit_card_id,
      dto.competence_month,
      userId,
      database,
    );
    if (existing) {
      const updated = await database.creditCardInvoice.update({
        where: { id: existing.id },
        data: {
          closing_date: dto.closing_date,
          due_date: dto.due_date,
          status: dto.status,
          paid_at: parseNullableDateOnly(dto.paid_at),
          paid_amount_cents: dto.paid_amount_cents ?? null,
        },
      });
      return mapInvoice(updated);
    }

    const created = await database.creditCardInvoice.create({
      data: {
        id: randomUUID(),
        user_id: userId,
        credit_card_id: dto.credit_card_id,
        competence_month: dto.competence_month,
        closing_date: dto.closing_date,
        due_date: dto.due_date,
        status: dto.status,
        paid_at: parseNullableDateOnly(dto.paid_at),
        paid_amount_cents: dto.paid_amount_cents ?? null,
      },
    });
    return mapInvoice(created);
  }

  async listExpensesForInvoice(
    userId: string,
    creditCardId: string,
    competenceMonth: string,
    tx?: DbClient,
  ): Promise<Expense[]> {
    const rows = await this.client(tx).expense.findMany({
      where: {
        user_id: userId,
        credit_card_id: creditCardId,
        invoice_month: competenceMonth,
      },
      orderBy: [{ expense_date: 'desc' }, { created_at: 'desc' }],
    });
    return rows.map(mapExpense);
  }

  async sumExpensesForInvoice(
    userId: string,
    creditCardId: string,
    competenceMonth: string,
    tx?: DbClient,
  ): Promise<number> {
    const agg = await this.client(tx).expense.aggregate({
      where: {
        user_id: userId,
        credit_card_id: creditCardId,
        invoice_month: competenceMonth,
      },
      _sum: { amount_cents: true },
    });
    return agg._sum.amount_cents ?? 0;
  }

  async sumVrIncomesUpToDate(
    userId: string,
    creditCardId: string,
    upToDate: string,
    tx?: DbClient,
  ): Promise<number> {
    const agg = await this.client(tx).income.aggregate({
      where: {
        user_id: userId,
        credit_card_id: creditCardId,
        received_date: { lte: upToDate },
      },
      _sum: { amount_cents: true },
    });
    return agg._sum.amount_cents ?? 0;
  }

  async sumVrIncomesUpToMonth(
    userId: string,
    creditCardId: string,
    upToMonth: string,
    tx?: DbClient,
  ): Promise<number> {
    const rows = await this.client(tx).$queryRaw<Array<{ total_cents: bigint | number | null }>>`
      SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM "income"
      WHERE user_id = ${userId}
        AND credit_card_id = ${creditCardId}
        AND SUBSTRING(received_date, 1, 7) <= ${upToMonth}
    `;
    return Number(rows[0]?.total_cents ?? 0);
  }

  async sumVrExpensesUpToMonth(
    userId: string,
    creditCardId: string,
    upToMonth: string,
    tx?: DbClient,
  ): Promise<number> {
    const agg = await this.client(tx).expense.aggregate({
      where: {
        user_id: userId,
        credit_card_id: creditCardId,
        invoice_month: { lte: upToMonth },
      },
      _sum: { amount_cents: true },
    });
    return agg._sum.amount_cents ?? 0;
  }

  async sumPendingByCard(
    userId: string,
    creditCardId: string,
    currentInvoiceMonth?: string,
    tx?: DbClient,
  ): Promise<number> {
    const agg = await this.client(tx).expense.aggregate({
      where: {
        user_id: userId,
        credit_card_id: creditCardId,
        payment_status: 'pending',
        ...(currentInvoiceMonth
          ? {
              OR: [
                { recurrence_rule_id: null },
                { installment_group_id: { not: null } },
                { invoice_month: { lte: currentInvoiceMonth } },
              ],
            }
          : {}),
      },
      _sum: { amount_cents: true },
    });
    return agg._sum.amount_cents ?? 0;
  }

  async listPendingByCard(
    userId: string,
    creditCardId: string,
    currentInvoiceMonth?: string,
    tx?: DbClient,
  ): Promise<Expense[]> {
    const rows = await this.client(tx).expense.findMany({
      where: {
        user_id: userId,
        credit_card_id: creditCardId,
        payment_status: 'pending',
        ...(currentInvoiceMonth
          ? {
              OR: [
                { recurrence_rule_id: null },
                { installment_group_id: { not: null } },
                { invoice_month: { lte: currentInvoiceMonth } },
              ],
            }
          : {}),
      },
      orderBy: [{ invoice_month: 'asc' }, { expense_date: 'asc' }, { created_at: 'asc' }],
    });
    return rows.map(mapExpense);
  }

  async listPendingByCardAndMonths(
    userId: string,
    creditCardId: string,
    invoiceMonths: string[],
    tx?: DbClient,
  ): Promise<Expense[]> {
    if (invoiceMonths.length === 0) {
      return [];
    }

    const rows = await this.client(tx).expense.findMany({
      where: {
        user_id: userId,
        credit_card_id: creditCardId,
        payment_status: 'pending',
        invoice_month: { in: invoiceMonths },
      },
      orderBy: [{ invoice_month: 'asc' }, { expense_date: 'asc' }, { created_at: 'asc' }],
    });
    return rows.map(mapExpense);
  }

  async sumAllPendingCreditCardExpenses(userId?: string, tx?: DbClient): Promise<number> {
    const agg = await this.client(tx).expense.aggregate({
      where: {
        ...(userId !== undefined ? { user_id: userId } : {}),
        credit_card_id: { not: null },
        payment_status: 'pending',
        credit_card: {
          brand: { not: 'vr' },
          ...(userId !== undefined ? { user_id: userId } : {}),
        },
      },
      _sum: { amount_cents: true },
    });
    return agg._sum.amount_cents ?? 0;
  }

  async listDistinctPendingMonthsByCard(
    userId: string,
    creditCardId: string,
    tx?: DbClient,
  ): Promise<Array<{ invoice_month: string; total_cents: number }>> {
    const groups = await this.client(tx).expense.groupBy({
      by: ['invoice_month'],
      where: {
        user_id: userId,
        credit_card_id: creditCardId,
        invoice_month: { not: null },
        payment_status: 'pending',
      },
      _sum: { amount_cents: true },
      orderBy: { invoice_month: 'asc' },
    });

    return groups
      .filter((g): g is typeof g & { invoice_month: string } => g.invoice_month !== null)
      .map((g) => ({
        invoice_month: g.invoice_month,
        total_cents: g._sum.amount_cents ?? 0,
      }));
  }

  async updateExpensesPaymentStatus(
    userId: string,
    creditCardId: string,
    competenceMonth: string,
    paymentStatus: 'paid' | 'pending',
    tx?: DbClient,
  ): Promise<void> {
    await this.client(tx).expense.updateMany({
      where: {
        user_id: userId,
        credit_card_id: creditCardId,
        invoice_month: competenceMonth,
      },
      data: {
        payment_status: paymentStatus,
      },
    });
  }
}
