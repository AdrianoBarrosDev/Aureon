import { randomUUID } from 'node:crypto';
import type { InvestmentPosition as PrismaPosition } from '@prisma/client';
import { prisma, toIsoString, type DbClient } from '../../../database/prisma.js';
import type { InvestmentPosition } from '../types/index.js';

export interface UpsertPositionDTO {
  id?: string;
  asset_id: string;
  quantity: number;
  average_price_cents: number;
  total_cost_cents: number;
  realized_pnl_cents: number;
}

function mapPosition(row: PrismaPosition): InvestmentPosition {
  return {
    id: row.id,
    user_id: row.user_id,
    asset_id: row.asset_id,
    quantity: row.quantity,
    average_price_cents: row.average_price_cents,
    total_cost_cents: row.total_cost_cents,
    realized_pnl_cents: row.realized_pnl_cents,
    updated_at: toIsoString(row.updated_at),
  };
}

export class InvestmentPositionRepository {
  constructor(private readonly db: DbClient = prisma) {}

  private client(tx?: DbClient): DbClient {
    return tx ?? this.db;
  }

  async findAll(userId: string, tx?: DbClient): Promise<InvestmentPosition[]> {
    const rows = await this.client(tx).investmentPosition.findMany({
      where: { user_id: userId },
    });
    return rows.map(mapPosition);
  }

  async findOpenPositions(userId: string, tx?: DbClient): Promise<InvestmentPosition[]> {
    const rows = await this.client(tx).investmentPosition.findMany({
      where: { user_id: userId, quantity: { gt: 0 } },
    });
    return rows.map(mapPosition);
  }

  async findByAssetId(
    userId: string,
    assetId: string,
    tx?: DbClient,
  ): Promise<InvestmentPosition | null> {
    const row = await this.client(tx).investmentPosition.findFirst({
      where: { user_id: userId, asset_id: assetId },
    });
    return row ? mapPosition(row) : null;
  }

  async upsertPosition(
    userId: string,
    dto: UpsertPositionDTO,
    tx?: DbClient,
  ): Promise<InvestmentPosition> {
    const database = this.client(tx);
    const existing = await this.findByAssetId(userId, dto.asset_id, database);
    if (existing) {
      const updated = await database.investmentPosition.update({
        where: { id: existing.id },
        data: {
          quantity: dto.quantity,
          average_price_cents: dto.average_price_cents,
          total_cost_cents: dto.total_cost_cents,
          realized_pnl_cents: dto.realized_pnl_cents,
        },
      });
      return mapPosition(updated);
    }

    const created = await database.investmentPosition.create({
      data: {
        id: dto.id ?? randomUUID(),
        user_id: userId,
        asset_id: dto.asset_id,
        quantity: dto.quantity,
        average_price_cents: dto.average_price_cents,
        total_cost_cents: dto.total_cost_cents,
        realized_pnl_cents: dto.realized_pnl_cents,
      },
    });
    return mapPosition(created);
  }

  async deleteByAssetId(userId: string, assetId: string, tx?: DbClient): Promise<boolean> {
    const result = await this.client(tx).investmentPosition.deleteMany({
      where: { user_id: userId, asset_id: assetId },
    });
    return result.count > 0;
  }
}
