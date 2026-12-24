import { randomUUID } from 'node:crypto';
import type { InvestmentTransaction as PrismaInvTx, Prisma } from '@prisma/client';
import { prisma, toIsoString, type DbClient } from '../../../database/prisma.js';
import type {
  AssetType,
  InvestmentTransaction,
  InvestmentTransactionType,
  InvestmentTransactionWithAsset,
} from '../types/index.js';

export interface CreateInvestmentTransactionDTO {
  id?: string;
  asset_id: string;
  transaction_type: InvestmentTransactionType;
  quantity: number;
  unit_price_cents: number;
  fees_cents?: number;
  transaction_date: string;
  notes?: string | null;
}

export interface UpdateInvestmentTransactionDTO {
  transaction_date?: string;
  fees_cents?: number;
  notes?: string | null;
}

export interface InvestmentTransactionFilterOptions {
  assetId?: string;
  transactionType?: InvestmentTransactionType;
  startDate?: string;
  endDate?: string;
}

function mapTransaction(row: PrismaInvTx): InvestmentTransaction {
  return {
    id: row.id,
    user_id: row.user_id,
    asset_id: row.asset_id,
    transaction_type: row.transaction_type as InvestmentTransactionType,
    quantity: row.quantity,
    unit_price_cents: row.unit_price_cents,
    fees_cents: row.fees_cents,
    transaction_date: row.transaction_date,
    notes: row.notes,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
}

export class InvestmentTransactionRepository {
  constructor(private readonly db: DbClient = prisma) {}

  private client(tx?: DbClient): DbClient {
    return tx ?? this.db;
  }

  async findAll(
    userId: string,
    filters: InvestmentTransactionFilterOptions = {},
    tx?: DbClient,
  ): Promise<InvestmentTransactionWithAsset[]> {
    const where: Prisma.InvestmentTransactionWhereInput = {
      user_id: userId,
      asset: { user_id: userId },
    };

    if (filters.assetId) {
      where.asset_id = filters.assetId;
    }
    if (filters.transactionType) {
      where.transaction_type = filters.transactionType;
    }
    if (filters.startDate || filters.endDate) {
      where.transaction_date = {
        ...(filters.startDate ? { gte: filters.startDate } : {}),
        ...(filters.endDate ? { lte: filters.endDate } : {}),
      };
    }

    const rows = await this.client(tx).investmentTransaction.findMany({
      where,
      include: {
        asset: {
          select: { ticker: true, name: true, asset_type: true },
        },
      },
      orderBy: [{ transaction_date: 'desc' }, { created_at: 'desc' }],
    });

    return rows.map((row) => ({
      ...mapTransaction(row),
      ticker: row.asset.ticker,
      asset_name: row.asset.name,
      asset_type: row.asset.asset_type as AssetType,
    }));
  }

  async findById(
    userId: string,
    id: string,
    tx?: DbClient,
  ): Promise<InvestmentTransaction | null> {
    const row = await this.client(tx).investmentTransaction.findFirst({
      where: { id, user_id: userId },
    });
    return row ? mapTransaction(row) : null;
  }

  async findByAssetIdChronological(
    userId: string,
    assetId: string,
    tx?: DbClient,
  ): Promise<InvestmentTransaction[]> {
    const rows = await this.client(tx).investmentTransaction.findMany({
      where: { user_id: userId, asset_id: assetId },
      orderBy: [{ transaction_date: 'asc' }, { created_at: 'asc' }],
    });
    return rows.map(mapTransaction);
  }

  async create(
    userId: string,
    dto: CreateInvestmentTransactionDTO,
    tx?: DbClient,
  ): Promise<InvestmentTransaction> {
    const created = await this.client(tx).investmentTransaction.create({
      data: {
        id: dto.id ?? randomUUID(),
        user_id: userId,
        asset_id: dto.asset_id,
        transaction_type: dto.transaction_type,
        quantity: dto.quantity,
        unit_price_cents: dto.unit_price_cents,
        fees_cents: dto.fees_cents ?? 0,
        transaction_date: dto.transaction_date,
        notes: dto.notes ?? null,
      },
    });
    return mapTransaction(created);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateInvestmentTransactionDTO,
    tx?: DbClient,
  ): Promise<InvestmentTransaction | null> {
    const database = this.client(tx);
    const existing = await this.findById(userId, id, database);
    if (!existing) {
      return null;
    }

    const updated = await database.investmentTransaction.update({
      where: { id },
      data: {
        transaction_date: dto.transaction_date ?? existing.transaction_date,
        fees_cents: dto.fees_cents ?? existing.fees_cents,
        notes: dto.notes !== undefined ? dto.notes : existing.notes,
      },
    });
    return mapTransaction(updated);
  }

  async delete(userId: string, id: string, tx?: DbClient): Promise<boolean> {
    const result = await this.client(tx).investmentTransaction.deleteMany({
      where: { id, user_id: userId },
    });
    return result.count > 0;
  }
}
