import { randomUUID } from 'node:crypto';
import type { AssetPrice as PrismaAssetPrice } from '@prisma/client';
import { prisma, toIsoString, type DbClient } from '../../../database/prisma.js';
import type { AssetPrice, PriceSource } from '../types/index.js';

export interface UpsertAssetPriceDTO {
  id?: string;
  asset_id: string;
  price_cents: number;
  reference_date: string;
  source?: PriceSource;
}

function mapAssetPrice(row: PrismaAssetPrice): AssetPrice {
  return {
    id: row.id,
    asset_id: row.asset_id,
    price_cents: row.price_cents,
    reference_date: row.reference_date,
    source: row.source as PriceSource,
    created_at: toIsoString(row.created_at),
  };
}

export class AssetPriceRepository {
  constructor(private readonly db: DbClient = prisma) {}

  private client(tx?: DbClient): DbClient {
    return tx ?? this.db;
  }

  async upsertPrice(
    userId: string,
    dto: UpsertAssetPriceDTO,
    tx?: DbClient,
  ): Promise<AssetPrice> {
    const database = this.client(tx);
    const ownsAsset = await database.asset.findFirst({
      where: { id: dto.asset_id, user_id: userId },
      select: { id: true },
    });
    if (!ownsAsset) {
      throw new Error(`Ativo ${dto.asset_id} não pertence ao usuário`);
    }

    const source: PriceSource = dto.source ?? 'manual';
    const saved = await database.assetPrice.upsert({
      where: {
        asset_id_reference_date: {
          asset_id: dto.asset_id,
          reference_date: dto.reference_date,
        },
      },
      create: {
        id: dto.id ?? randomUUID(),
        asset_id: dto.asset_id,
        price_cents: dto.price_cents,
        reference_date: dto.reference_date,
        source,
      },
      update: {
        price_cents: dto.price_cents,
        source,
      },
    });
    return mapAssetPrice(saved);
  }

  async findByAssetAndDate(
    userId: string,
    assetId: string,
    referenceDate: string,
    tx?: DbClient,
  ): Promise<AssetPrice | null> {
    const row = await this.client(tx).assetPrice.findFirst({
      where: {
        asset_id: assetId,
        reference_date: referenceDate,
        asset: { user_id: userId },
      },
    });
    return row ? mapAssetPrice(row) : null;
  }

  async findLatestByAssetId(
    userId: string,
    assetId: string,
    tx?: DbClient,
  ): Promise<AssetPrice | null> {
    const row = await this.client(tx).assetPrice.findFirst({
      where: {
        asset_id: assetId,
        asset: { user_id: userId },
      },
      orderBy: [{ reference_date: 'desc' }, { created_at: 'desc' }],
    });
    return row ? mapAssetPrice(row) : null;
  }

  async findLatestForAllAssets(userId: string, tx?: DbClient): Promise<AssetPrice[]> {
    const rows = await this.client(tx).$queryRaw<PrismaAssetPrice[]>`
      SELECT DISTINCT ON (ap.asset_id)
        ap.id, ap.asset_id, ap.price_cents, ap.reference_date, ap.source, ap.created_at
      FROM "asset_prices" ap
      INNER JOIN "assets" a ON a.id = ap.asset_id
      WHERE a.user_id = ${userId}
      ORDER BY ap.asset_id, ap.reference_date DESC, ap.created_at DESC
    `;
    return rows.map(mapAssetPrice);
  }

  async findHistoryByAssetId(
    userId: string,
    assetId: string,
    limit?: number,
    tx?: DbClient,
  ): Promise<AssetPrice[]> {
    const rows = await this.client(tx).assetPrice.findMany({
      where: {
        asset_id: assetId,
        asset: { user_id: userId },
      },
      orderBy: [{ reference_date: 'asc' }, { created_at: 'asc' }],
      ...(limit !== undefined ? { take: limit } : {}),
    });
    return rows.map(mapAssetPrice);
  }
}
