import { randomUUID } from 'node:crypto';
import type { PatrimonialSnapshot as PrismaSnapshot, Prisma } from '@prisma/client';
import { prisma, toIsoString, type DbClient } from '../../../database/prisma.js';
import type { PatrimonialSnapshot } from '../types/index.js';

export interface UpsertSnapshotDTO {
  id?: string;
  reference_date: string;
  cash_balance_cents: number;
  investment_value_cents: number;
  total_patrimony_cents: number;
  total_invested_cents: number;
  unrealized_pnl_cents: number;
}

function mapSnapshot(row: PrismaSnapshot): PatrimonialSnapshot {
  return {
    id: row.id,
    user_id: row.user_id,
    reference_date: row.reference_date,
    cash_balance_cents: row.cash_balance_cents,
    investment_value_cents: row.investment_value_cents,
    total_patrimony_cents: row.total_patrimony_cents,
    total_invested_cents: row.total_invested_cents,
    unrealized_pnl_cents: row.unrealized_pnl_cents,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
}

export class SnapshotRepository {
  constructor(private readonly db: DbClient = prisma) {}

  private client(tx?: DbClient): DbClient {
    return tx ?? this.db;
  }

  async findAll(userId: string, tx?: DbClient): Promise<PatrimonialSnapshot[]> {
    const rows = await this.client(tx).patrimonialSnapshot.findMany({
      where: { user_id: userId },
      orderBy: { reference_date: 'asc' },
    });
    return rows.map(mapSnapshot);
  }

  async findByDate(
    userId: string,
    referenceDate: string,
    tx?: DbClient,
  ): Promise<PatrimonialSnapshot | null> {
    const row = await this.client(tx).patrimonialSnapshot.findFirst({
      where: { user_id: userId, reference_date: referenceDate },
    });
    return row ? mapSnapshot(row) : null;
  }

  async findLatest(userId: string, tx?: DbClient): Promise<PatrimonialSnapshot | null> {
    const row = await this.client(tx).patrimonialSnapshot.findFirst({
      where: { user_id: userId },
      orderBy: { reference_date: 'desc' },
    });
    return row ? mapSnapshot(row) : null;
  }

  async findByPeriod(
    userId: string,
    startDate?: string,
    endDate?: string,
    tx?: DbClient,
  ): Promise<PatrimonialSnapshot[]> {
    const where: Prisma.PatrimonialSnapshotWhereInput = { user_id: userId };
    if (startDate || endDate) {
      where.reference_date = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {}),
      };
    }

    const rows = await this.client(tx).patrimonialSnapshot.findMany({
      where,
      orderBy: { reference_date: 'asc' },
    });
    return rows.map(mapSnapshot);
  }

  async upsert(
    userId: string,
    dto: UpsertSnapshotDTO,
    tx?: DbClient,
  ): Promise<PatrimonialSnapshot> {
    const database = this.client(tx);
    const existing = await this.findByDate(userId, dto.reference_date, database);
    if (existing) {
      const updated = await database.patrimonialSnapshot.update({
        where: { id: existing.id },
        data: {
          cash_balance_cents: dto.cash_balance_cents,
          investment_value_cents: dto.investment_value_cents,
          total_patrimony_cents: dto.total_patrimony_cents,
          total_invested_cents: dto.total_invested_cents,
          unrealized_pnl_cents: dto.unrealized_pnl_cents,
        },
      });
      return mapSnapshot(updated);
    }

    const created = await database.patrimonialSnapshot.create({
      data: {
        id: dto.id ?? randomUUID(),
        user_id: userId,
        reference_date: dto.reference_date,
        cash_balance_cents: dto.cash_balance_cents,
        investment_value_cents: dto.investment_value_cents,
        total_patrimony_cents: dto.total_patrimony_cents,
        total_invested_cents: dto.total_invested_cents,
        unrealized_pnl_cents: dto.unrealized_pnl_cents,
      },
    });
    return mapSnapshot(created);
  }
}
