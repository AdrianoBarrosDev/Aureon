import { randomUUID } from 'node:crypto';
import type { Income as PrismaIncome, Prisma } from '@prisma/client';
import { prisma, toIsoString, type DbClient } from '../../../database/prisma.js';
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

function mapIncome(row: PrismaIncome): Income {
  return {
    id: row.id,
    user_id: row.user_id,
    category_id: row.category_id,
    description: row.description,
    amount_cents: row.amount_cents,
    received_date: row.received_date,
    recurrence: (row.recurrence as RecurrenceType | null) ?? 'none',
    recurrence_rule_id: row.recurrence_rule_id,
    occurrence_month: row.occurrence_month,
    credit_card_id: row.credit_card_id,
    notes: row.notes,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
}

export class IncomeRepository {
  constructor(private readonly db: DbClient = prisma) {}

  private client(tx?: DbClient): DbClient {
    return tx ?? this.db;
  }

  async findAll(userId?: string, tx?: DbClient): Promise<Income[]> {
    const rows = await this.client(tx).income.findMany({
      where: userId !== undefined ? { user_id: userId } : undefined,
      orderBy: [{ received_date: 'desc' }, { created_at: 'desc' }],
    });
    return rows.map(mapIncome);
  }

  async findById(userId: string, id: string, tx?: DbClient): Promise<Income | null> {
    const row = await this.client(tx).income.findFirst({
      where: { id, user_id: userId },
    });
    return row ? mapIncome(row) : null;
  }

  async findByPeriod(
    userId: string,
    startDate?: string,
    endDate?: string,
    categoryId?: string,
    tx?: DbClient,
  ): Promise<Income[]> {
    const where: Prisma.IncomeWhereInput = { user_id: userId };
    if (startDate || endDate) {
      where.received_date = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {}),
      };
    }
    if (categoryId) {
      where.category_id = categoryId;
    }

    const rows = await this.client(tx).income.findMany({
      where,
      orderBy: [{ received_date: 'desc' }, { created_at: 'desc' }],
    });
    return rows.map(mapIncome);
  }

  async sumByPeriod(
    userId: string,
    startDate?: string,
    endDate?: string,
    categoryId?: string,
    tx?: DbClient,
  ): Promise<number> {
    const where: Prisma.IncomeWhereInput = { user_id: userId };
    if (startDate || endDate) {
      where.received_date = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {}),
      };
    }
    if (categoryId) {
      where.category_id = categoryId;
    }

    const agg = await this.client(tx).income.aggregate({
      where,
      _sum: { amount_cents: true },
    });
    return agg._sum.amount_cents ?? 0;
  }

  async create(userId: string, dto: CreateIncomeDTO, tx?: DbClient): Promise<Income> {
    const created = await this.client(tx).income.create({
      data: {
        id: dto.id ?? randomUUID(),
        user_id: userId,
        category_id: dto.category_id,
        description: dto.description,
        amount_cents: dto.amount_cents,
        received_date: dto.received_date,
        recurrence: dto.recurrence ?? 'none',
        recurrence_rule_id: dto.recurrence_rule_id ?? null,
        occurrence_month: dto.occurrence_month ?? null,
        credit_card_id: dto.credit_card_id ?? null,
        notes: dto.notes ?? null,
      },
    });
    return mapIncome(created);
  }

  async findExistingRuleIdsForMonth(
    userId: string,
    occurrenceMonth: string,
    tx?: DbClient,
  ): Promise<Set<string>> {
    const rows = await this.client(tx).income.findMany({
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
  ): Promise<Map<string, Income>> {
    const rows = await this.client(tx).income.findMany({
      where: {
        user_id: userId,
        recurrence_rule_id: { not: null },
        occurrence_month: occurrenceMonth,
      },
    });
    const map = new Map<string, Income>();
    for (const row of rows) {
      if (row.recurrence_rule_id) {
        map.set(row.recurrence_rule_id, mapIncome(row));
      }
    }
    return map;
  }

  async findDueWithoutCash(
    userId: string,
    referenceDate: string,
    tx?: DbClient,
  ): Promise<Income[]> {
    const rows = await this.client(tx).$queryRaw<PrismaIncome[]>`
      SELECT i.id, i.user_id, i.category_id, i.description, i.amount_cents, i.received_date, i.recurrence,
             i.recurrence_rule_id, i.occurrence_month, i.credit_card_id, i.notes, i.created_at, i.updated_at
      FROM "income" i
      LEFT JOIN "cash_transactions" ct
        ON ct.reference_type = 'income' AND ct.reference_id = i.id AND ct.user_id = i.user_id
      WHERE i.user_id = ${userId}
        AND i.recurrence_rule_id IS NOT NULL
        AND i.credit_card_id IS NULL
        AND i.received_date <= ${referenceDate}
        AND ct.id IS NULL
    `;
    return rows.map(mapIncome);
  }

  async findByRuleId(userId: string, ruleId: string, tx?: DbClient): Promise<Income[]> {
    const rows = await this.client(tx).income.findMany({
      where: { user_id: userId, recurrence_rule_id: ruleId },
    });
    return rows.map(mapIncome);
  }

  async deleteByRuleId(userId: string, ruleId: string, tx?: DbClient): Promise<number> {
    const result = await this.client(tx).income.deleteMany({
      where: { user_id: userId, recurrence_rule_id: ruleId },
    });
    return result.count;
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateIncomeDTO,
    tx?: DbClient,
  ): Promise<Income | null> {
    const database = this.client(tx);
    const existing = await this.findById(userId, id, database);
    if (!existing) {
      return null;
    }

    const updated = await database.income.update({
      where: { id },
      data: {
        category_id: dto.category_id ?? existing.category_id,
        description: dto.description ?? existing.description,
        amount_cents: dto.amount_cents ?? existing.amount_cents,
        received_date: dto.received_date ?? existing.received_date,
        recurrence: dto.recurrence ?? existing.recurrence,
        notes: dto.notes !== undefined ? dto.notes : existing.notes,
      },
    });
    return mapIncome(updated);
  }

  async delete(userId: string, id: string, tx?: DbClient): Promise<boolean> {
    const result = await this.client(tx).income.deleteMany({
      where: { id, user_id: userId },
    });
    return result.count > 0;
  }
}
