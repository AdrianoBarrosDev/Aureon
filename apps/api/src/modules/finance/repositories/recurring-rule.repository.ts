import { randomUUID } from 'node:crypto';
import type { RecurringRule as PrismaRecurringRule } from '@prisma/client';
import { prisma, toIsoString, type DbClient } from '../../../database/prisma.js';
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

export type UpdateRecurringRuleDTO = Partial<
  Pick<
    CreateRecurringRuleDTO,
    'description' | 'amount_cents' | 'day_of_month' | 'start_date' | 'end_date' | 'notes'
  >
> & { is_active?: number };

function mapRule(row: PrismaRecurringRule): RecurringRule {
  return {
    id: row.id,
    user_id: row.user_id,
    kind: row.kind as CategoryType,
    description: row.description,
    amount_cents: row.amount_cents,
    category_id: row.category_id,
    notes: row.notes,
    frequency: row.frequency as 'monthly' | 'yearly',
    day_of_month: row.day_of_month,
    start_date: row.start_date,
    end_date: row.end_date,
    is_active: row.is_active,
    credit_card_id: row.credit_card_id,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
}

export class RecurringRuleRepository {
  constructor(private readonly db: DbClient = prisma) {}

  private client(tx?: DbClient): DbClient {
    return tx ?? this.db;
  }

  async create(
    userId: string,
    dto: CreateRecurringRuleDTO,
    tx?: DbClient,
  ): Promise<RecurringRule> {
    const created = await this.client(tx).recurringRule.create({
      data: {
        id: dto.id ?? randomUUID(),
        user_id: userId,
        kind: dto.kind,
        description: dto.description,
        amount_cents: dto.amount_cents,
        category_id: dto.category_id,
        notes: dto.notes ?? null,
        frequency: dto.frequency,
        day_of_month: dto.day_of_month,
        start_date: dto.start_date,
        end_date: dto.end_date ?? null,
        is_active: 1,
        credit_card_id: dto.credit_card_id ?? null,
      },
    });
    return mapRule(created);
  }

  async findById(userId: string, id: string, tx?: DbClient): Promise<RecurringRule | null> {
    const row = await this.client(tx).recurringRule.findFirst({
      where: { id, user_id: userId },
    });
    return row ? mapRule(row) : null;
  }

  async findByCreditCardId(
    userId: string,
    creditCardId: string,
    kind?: CategoryType,
    tx?: DbClient,
  ): Promise<RecurringRule[]> {
    const rows = await this.client(tx).recurringRule.findMany({
      where: {
        user_id: userId,
        credit_card_id: creditCardId,
        ...(kind ? { kind } : {}),
      },
    });
    return rows.map(mapRule);
  }

  async findActiveUpToDate(
    userId: string,
    endOfMonthIso: string,
    startOfMonthIso: string,
    tx?: DbClient,
  ): Promise<RecurringRule[]> {
    const rows = await this.client(tx).recurringRule.findMany({
      where: {
        user_id: userId,
        is_active: 1,
        start_date: { lte: endOfMonthIso },
        OR: [{ end_date: null }, { end_date: { gte: startOfMonthIso } }],
      },
    });
    return rows.map(mapRule);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateRecurringRuleDTO,
    tx?: DbClient,
  ): Promise<RecurringRule | null> {
    const database = this.client(tx);
    const existing = await this.findById(userId, id, database);
    if (!existing) {
      return null;
    }

    const updated = await database.recurringRule.update({
      where: { id },
      data: {
        description: dto.description ?? existing.description,
        amount_cents: dto.amount_cents ?? existing.amount_cents,
        day_of_month: dto.day_of_month ?? existing.day_of_month,
        start_date: dto.start_date ?? existing.start_date,
        end_date: dto.end_date !== undefined ? dto.end_date : existing.end_date,
        is_active: dto.is_active !== undefined ? dto.is_active : existing.is_active,
        notes: dto.notes !== undefined ? dto.notes : existing.notes,
      },
    });
    return mapRule(updated);
  }

  async deleteByCreditCardId(
    userId: string,
    creditCardId: string,
    kind?: CategoryType,
    tx?: DbClient,
  ): Promise<number> {
    const result = await this.client(tx).recurringRule.deleteMany({
      where: {
        user_id: userId,
        credit_card_id: creditCardId,
        ...(kind ? { kind } : {}),
      },
    });
    return result.count;
  }

  async findExcludedRuleIdsForMonth(
    userId: string,
    occurrenceMonth: string,
    tx?: DbClient,
  ): Promise<Set<string>> {
    const rows = await this.client(tx).recurringExclusion.findMany({
      where: {
        occurrence_month: occurrenceMonth,
        rule: { user_id: userId },
      },
      select: { rule_id: true },
    });
    return new Set(rows.map((r) => r.rule_id));
  }

  async addExclusion(
    userId: string,
    ruleId: string,
    occurrenceMonth: string,
    tx?: DbClient,
  ): Promise<void> {
    const database = this.client(tx);
    const ownsRule = await database.recurringRule.findFirst({
      where: { id: ruleId, user_id: userId },
      select: { id: true },
    });
    if (!ownsRule) {
      return;
    }
    await database.recurringExclusion.createMany({
      data: [{ rule_id: ruleId, occurrence_month: occurrenceMonth }],
      skipDuplicates: true,
    });
  }

  async deleteById(userId: string, id: string, tx?: DbClient): Promise<boolean> {
    const result = await this.client(tx).recurringRule.deleteMany({
      where: { id, user_id: userId },
    });
    return result.count > 0;
  }
}
