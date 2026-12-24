import { randomUUID } from 'node:crypto';
import type { CreditCard as PrismaCreditCard } from '@prisma/client';
import { prisma, toIsoString, type DbClient } from '../../../database/prisma.js';
import type { CreditCard, CreditCardBrand } from '../types/index.js';

export interface CreateCreditCardDTO {
  id?: string;
  name: string;
  brand?: CreditCardBrand;
  last_four: string;
  limit_cents: number;
  initial_balance_cents?: number;
  closing_day?: number | null;
  due_day?: number | null;
  recharge_day?: number | null;
  color?: string;
}

export interface UpdateCreditCardDTO {
  name?: string;
  brand?: CreditCardBrand;
  last_four?: string;
  limit_cents?: number;
  initial_balance_cents?: number;
  closing_day?: number | null;
  due_day?: number | null;
  recharge_day?: number | null;
  color?: string;
}

function mapCreditCard(row: PrismaCreditCard): CreditCard {
  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    brand: row.brand as CreditCardBrand,
    last_four: row.last_four,
    limit_cents: row.limit_cents,
    initial_balance_cents: row.initial_balance_cents,
    closing_day: row.closing_day,
    due_day: row.due_day,
    recharge_day: row.recharge_day,
    color: row.color ?? '#133C2E',
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
}

export class CreditCardRepository {
  constructor(private readonly db: DbClient = prisma) {}

  private client(tx?: DbClient): DbClient {
    return tx ?? this.db;
  }

  async findAll(userId: string, tx?: DbClient): Promise<CreditCard[]> {
    const rows = await this.client(tx).creditCard.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'asc' },
    });
    return rows.map(mapCreditCard);
  }

  async findVrCardIds(userId?: string, tx?: DbClient): Promise<Set<string>> {
    const rows = await this.client(tx).creditCard.findMany({
      where: {
        ...(userId !== undefined ? { user_id: userId } : {}),
        brand: 'vr',
      },
      select: { id: true },
    });
    return new Set(rows.map((r) => r.id));
  }

  async findById(id: string, userId?: string, tx?: DbClient): Promise<CreditCard | null> {
    const row = await this.client(tx).creditCard.findFirst({
      where: {
        id,
        ...(userId !== undefined ? { user_id: userId } : {}),
      },
    });
    return row ? mapCreditCard(row) : null;
  }

  async create(userId: string, dto: CreateCreditCardDTO, tx?: DbClient): Promise<CreditCard> {
    const created = await this.client(tx).creditCard.create({
      data: {
        id: dto.id ?? randomUUID(),
        user_id: userId,
        name: dto.name,
        brand: dto.brand ?? 'mastercard',
        last_four: dto.last_four,
        limit_cents: dto.limit_cents,
        initial_balance_cents: dto.initial_balance_cents ?? 0,
        closing_day: dto.closing_day ?? null,
        due_day: dto.due_day ?? null,
        recharge_day: dto.recharge_day ?? null,
        color: dto.color ?? '#133C2E',
      },
    });
    return mapCreditCard(created);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateCreditCardDTO,
    tx?: DbClient,
  ): Promise<CreditCard | null> {
    const database = this.client(tx);
    const existing = await this.findById(id, userId, database);
    if (!existing) {
      return null;
    }

    const updated = await database.creditCard.update({
      where: { id },
      data: {
        name: dto.name ?? existing.name,
        brand: dto.brand ?? existing.brand,
        last_four: dto.last_four ?? existing.last_four,
        limit_cents: dto.limit_cents ?? existing.limit_cents,
        initial_balance_cents:
          dto.initial_balance_cents !== undefined
            ? dto.initial_balance_cents
            : existing.initial_balance_cents,
        closing_day: dto.closing_day !== undefined ? dto.closing_day : existing.closing_day,
        due_day: dto.due_day !== undefined ? dto.due_day : existing.due_day,
        recharge_day: dto.recharge_day !== undefined ? dto.recharge_day : existing.recharge_day,
        color: dto.color ?? existing.color,
      },
    });
    return mapCreditCard(updated);
  }

  async delete(userId: string, id: string, tx?: DbClient): Promise<boolean> {
    const result = await this.client(tx).creditCard.deleteMany({
      where: { id, user_id: userId },
    });
    return result.count > 0;
  }
}
