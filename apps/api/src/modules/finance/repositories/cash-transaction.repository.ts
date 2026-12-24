import { randomUUID } from 'node:crypto';
import type { CashTransaction as PrismaCashTransaction, Prisma } from '@prisma/client';
import { prisma, toIsoString, type DbClient } from '../../../database/prisma.js';
import type { CashTransaction, CashTransactionType, ReferenceType } from '../types/index.js';

export interface CreateCashTransactionDTO {
  id?: string;
  transaction_type: CashTransactionType;
  amount_cents: number;
  transaction_date: string;
  description: string;
  reference_type?: ReferenceType | null;
  reference_id?: string | null;
}

export interface CashTransactionFilterOptions {
  startDate?: string;
  endDate?: string;
  transactionType?: CashTransactionType;
}

function mapCashTransaction(row: PrismaCashTransaction): CashTransaction {
  return {
    id: row.id,
    user_id: row.user_id,
    transaction_type: row.transaction_type as CashTransactionType,
    amount_cents: row.amount_cents,
    transaction_date: row.transaction_date,
    description: row.description,
    reference_type: (row.reference_type as ReferenceType | null) ?? null,
    reference_id: row.reference_id,
    created_at: toIsoString(row.created_at),
  };
}

export class CashTransactionRepository {
  constructor(private readonly db: DbClient = prisma) {}

  private client(tx?: DbClient): DbClient {
    return tx ?? this.db;
  }

  async findAll(userId: string, tx?: DbClient): Promise<CashTransaction[]> {
    const rows = await this.client(tx).cashTransaction.findMany({
      where: { user_id: userId },
      orderBy: [{ transaction_date: 'desc' }, { created_at: 'desc' }],
    });
    return rows.map(mapCashTransaction);
  }

  async findById(userId: string, id: string, tx?: DbClient): Promise<CashTransaction | null> {
    const row = await this.client(tx).cashTransaction.findFirst({
      where: { id, user_id: userId },
    });
    return row ? mapCashTransaction(row) : null;
  }

  async findByPeriod(
    userId: string,
    startDate?: string,
    endDate?: string,
    transactionType?: CashTransactionType,
    tx?: DbClient,
  ): Promise<CashTransaction[]> {
    const where: Prisma.CashTransactionWhereInput = { user_id: userId };
    if (startDate || endDate) {
      where.transaction_date = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {}),
      };
    }
    if (transactionType) {
      where.transaction_type = transactionType;
    }

    const rows = await this.client(tx).cashTransaction.findMany({
      where,
      orderBy: [{ transaction_date: 'desc' }, { created_at: 'desc' }],
    });
    return rows.map(mapCashTransaction);
  }

  async create(
    userId: string,
    dto: CreateCashTransactionDTO,
    tx?: DbClient,
  ): Promise<CashTransaction> {
    const created = await this.client(tx).cashTransaction.create({
      data: {
        id: dto.id ?? randomUUID(),
        user_id: userId,
        transaction_type: dto.transaction_type,
        amount_cents: dto.amount_cents,
        transaction_date: dto.transaction_date,
        description: dto.description,
        reference_type: dto.reference_type ?? null,
        reference_id: dto.reference_id ?? null,
      },
    });
    return mapCashTransaction(created);
  }

  async delete(userId: string, id: string, tx?: DbClient): Promise<boolean> {
    const result = await this.client(tx).cashTransaction.deleteMany({
      where: { id, user_id: userId },
    });
    return result.count > 0;
  }

  async findByReference(
    userId: string,
    referenceType: ReferenceType,
    referenceId: string,
    tx?: DbClient,
  ): Promise<CashTransaction | null> {
    const row = await this.client(tx).cashTransaction.findFirst({
      where: {
        user_id: userId,
        reference_type: referenceType,
        reference_id: referenceId,
      },
    });
    return row ? mapCashTransaction(row) : null;
  }

  async deleteByReference(
    userId: string,
    referenceType: ReferenceType,
    referenceId: string,
    tx?: DbClient,
  ): Promise<boolean> {
    const result = await this.client(tx).cashTransaction.deleteMany({
      where: {
        user_id: userId,
        reference_type: referenceType,
        reference_id: referenceId,
      },
    });
    return result.count > 0;
  }
}
