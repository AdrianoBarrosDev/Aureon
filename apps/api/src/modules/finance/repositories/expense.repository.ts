import { randomUUID } from 'node:crypto';
import type { Expense as PrismaExpense, Prisma } from '@prisma/client';
import { prisma, toIsoString, type DbClient } from '../../../database/prisma.js';
import type { Expense, PaymentStatus, RecurrenceType } from '../types/index.js';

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

export function mapExpense(row: PrismaExpense): Expense {
  return {
    id: row.id,
    user_id: row.user_id,
    category_id: row.category_id,
    description: row.description,
    amount_cents: row.amount_cents,
    expense_date: row.expense_date,
    due_date: row.due_date,
    payment_status: row.payment_status as PaymentStatus,
    recurrence: (row.recurrence as RecurrenceType | null) ?? 'none',
    recurrence_rule_id: row.recurrence_rule_id,
    occurrence_month: row.occurrence_month,
    notes: row.notes,
    credit_card_id: row.credit_card_id,
    invoice_month: row.invoice_month,
    installment_group_id: row.installment_group_id,
    installment_number: row.installment_number,
    installment_total: row.installment_total,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
}

export class ExpenseRepository {
  constructor(private readonly db: DbClient = prisma) {}

  private client(tx?: DbClient): DbClient {
    return tx ?? this.db;
  }

  async findAll(userId?: string, tx?: DbClient): Promise<Expense[]> {
    const rows = await this.client(tx).expense.findMany({
      where: userId !== undefined ? { user_id: userId } : undefined,
      orderBy: [{ expense_date: 'desc' }, { created_at: 'desc' }],
    });
    return rows.map(mapExpense);
  }

  async findById(userId: string, id: string, tx?: DbClient): Promise<Expense | null> {
    const row = await this.client(tx).expense.findFirst({
      where: { id, user_id: userId },
    });
    return row ? mapExpense(row) : null;
  }

  async findByPeriod(
    userId: string,
    startDate?: string,
    endDate?: string,
    categoryId?: string,
    paymentStatus?: PaymentStatus,
    tx?: DbClient,
  ): Promise<Expense[]> {
    const where: Prisma.ExpenseWhereInput = { user_id: userId };
    if (startDate || endDate) {
      where.expense_date = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {}),
      };
    }
    if (categoryId) {
      where.category_id = categoryId;
    }
    if (paymentStatus) {
      where.payment_status = paymentStatus;
    }

    const rows = await this.client(tx).expense.findMany({
      where,
      orderBy: [{ expense_date: 'desc' }, { created_at: 'desc' }],
    });
    return rows.map(mapExpense);
  }

  async sumByPeriod(
    userId: string,
    startDate?: string,
    endDate?: string,
    categoryId?: string,
    paymentStatus?: PaymentStatus,
    tx?: DbClient,
  ): Promise<number> {
    const where: Prisma.ExpenseWhereInput = { user_id: userId };
    if (startDate || endDate) {
      where.expense_date = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {}),
      };
    }
    if (categoryId) {
      where.category_id = categoryId;
    }
    if (paymentStatus) {
      where.payment_status = paymentStatus;
    }

    const agg = await this.client(tx).expense.aggregate({
      where,
      _sum: { amount_cents: true },
    });
    return agg._sum.amount_cents ?? 0;
  }

  async create(userId: string, dto: CreateExpenseDTO, tx?: DbClient): Promise<Expense> {
    const created = await this.client(tx).expense.create({
      data: {
        id: dto.id ?? randomUUID(),
        user_id: userId,
        category_id: dto.category_id,
        description: dto.description,
        amount_cents: dto.amount_cents,
        expense_date: dto.expense_date,
        due_date: dto.due_date ?? null,
        payment_status: dto.payment_status ?? 'paid',
        recurrence: dto.recurrence ?? 'none',
        recurrence_rule_id: dto.recurrence_rule_id ?? null,
        occurrence_month: dto.occurrence_month ?? null,
        notes: dto.notes ?? null,
        credit_card_id: dto.credit_card_id ?? null,
        invoice_month: dto.invoice_month ?? null,
        installment_group_id: dto.installment_group_id ?? null,
        installment_number: dto.installment_number ?? null,
        installment_total: dto.installment_total ?? null,
      },
    });
    return mapExpense(created);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateExpenseDTO,
    tx?: DbClient,
  ): Promise<Expense | null> {
    const database = this.client(tx);
    const existing = await this.findById(userId, id, database);
    if (!existing) {
      return null;
    }

    const updated = await database.expense.update({
      where: { id },
      data: {
        category_id: dto.category_id ?? existing.category_id,
        description: dto.description ?? existing.description,
        amount_cents: dto.amount_cents ?? existing.amount_cents,
        expense_date: dto.expense_date ?? existing.expense_date,
        due_date: dto.due_date !== undefined ? dto.due_date : existing.due_date,
        payment_status: dto.payment_status ?? existing.payment_status,
        recurrence: dto.recurrence ?? existing.recurrence,
        notes: dto.notes !== undefined ? dto.notes : existing.notes,
        credit_card_id:
          dto.credit_card_id !== undefined ? dto.credit_card_id : existing.credit_card_id,
        invoice_month:
          dto.invoice_month !== undefined ? dto.invoice_month : existing.invoice_month,
      },
    });
    return mapExpense(updated);
  }

  async findExistingRuleIdsForMonth(
    userId: string,
    occurrenceMonth: string,
    tx?: DbClient,
  ): Promise<Set<string>> {
    const rows = await this.client(tx).expense.findMany({
      where: {
        user_id: userId,
        recurrence_rule_id: { not: null },
        occurrence_month: occurrenceMonth,
      },
      select: { recurrence_rule_id: true },
    });
    return new Set(
      rows
        .map((r) => r.recurrence_rule_id)
        .filter((id): id is string => typeof id === 'string'),
    );
  }

  async findByMonthWithRule(
    userId: string,
    occurrenceMonth: string,
    tx?: DbClient,
  ): Promise<Map<string, Expense>> {
    const rows = await this.client(tx).expense.findMany({
      where: {
        user_id: userId,
        recurrence_rule_id: { not: null },
        occurrence_month: occurrenceMonth,
      },
    });
    const map = new Map<string, Expense>();
    for (const row of rows) {
      if (row.recurrence_rule_id) {
        map.set(row.recurrence_rule_id, mapExpense(row));
      }
    }
    return map;
  }

  async findByRuleId(userId: string, ruleId: string, tx?: DbClient): Promise<Expense[]> {
    const rows = await this.client(tx).expense.findMany({
      where: { user_id: userId, recurrence_rule_id: ruleId },
    });
    return rows.map(mapExpense);
  }

  async deleteByRuleId(userId: string, ruleId: string, tx?: DbClient): Promise<number> {
    const result = await this.client(tx).expense.deleteMany({
      where: { user_id: userId, recurrence_rule_id: ruleId },
    });
    return result.count;
  }

  async delete(userId: string, id: string, tx?: DbClient): Promise<boolean> {
    const result = await this.client(tx).expense.deleteMany({
      where: { id, user_id: userId },
    });
    return result.count > 0;
  }
}
