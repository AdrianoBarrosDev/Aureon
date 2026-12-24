import { randomUUID } from 'node:crypto';
import type { Asset as PrismaAsset, Prisma } from '@prisma/client';
import { prisma, toIsoString, type DbClient } from '../../../database/prisma.js';
import type { Asset, AssetType } from '../types/index.js';

export interface CreateAssetDTO {
  id?: string;
  ticker: string;
  name: string;
  asset_type: AssetType;
  description?: string | null;
}

export interface UpdateAssetDTO {
  ticker?: string;
  name?: string;
  asset_type?: AssetType;
  description?: string | null;
}

export interface AssetFilterOptions {
  assetType?: AssetType;
  search?: string;
}

function mapAsset(row: PrismaAsset): Asset {
  return {
    id: row.id,
    user_id: row.user_id,
    ticker: row.ticker,
    name: row.name,
    asset_type: row.asset_type as AssetType,
    description: row.description,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
}

export class AssetRepository {
  constructor(private readonly db: DbClient = prisma) {}

  private client(tx?: DbClient): DbClient {
    return tx ?? this.db;
  }

  async findAll(
    userId: string,
    filters: AssetFilterOptions = {},
    tx?: DbClient,
  ): Promise<Asset[]> {
    const where: Prisma.AssetWhereInput = { user_id: userId };

    if (filters.assetType) {
      where.asset_type = filters.assetType;
    }

    if (filters.search && filters.search.trim().length > 0) {
      const term = filters.search.trim();
      where.OR = [
        { ticker: { contains: term, mode: 'insensitive' } },
        { name: { contains: term, mode: 'insensitive' } },
      ];
    }

    const rows = await this.client(tx).asset.findMany({
      where,
      orderBy: { ticker: 'asc' },
    });
    return rows.map(mapAsset);
  }

  async findById(userId: string, id: string, tx?: DbClient): Promise<Asset | null> {
    const row = await this.client(tx).asset.findFirst({
      where: { id, user_id: userId },
    });
    return row ? mapAsset(row) : null;
  }

  async findByTicker(userId: string, ticker: string, tx?: DbClient): Promise<Asset | null> {
    const row = await this.client(tx).asset.findFirst({
      where: {
        user_id: userId,
        ticker: { equals: ticker.trim(), mode: 'insensitive' },
      },
    });
    return row ? mapAsset(row) : null;
  }

  async create(userId: string, dto: CreateAssetDTO, tx?: DbClient): Promise<Asset> {
    const created = await this.client(tx).asset.create({
      data: {
        id: dto.id ?? randomUUID(),
        user_id: userId,
        ticker: dto.ticker.toUpperCase(),
        name: dto.name,
        asset_type: dto.asset_type,
        description: dto.description ?? null,
      },
    });
    return mapAsset(created);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateAssetDTO,
    tx?: DbClient,
  ): Promise<Asset | null> {
    const database = this.client(tx);
    const existing = await this.findById(userId, id, database);
    if (!existing) return null;

    const updated = await database.asset.update({
      where: { id },
      data: {
        ticker: dto.ticker !== undefined ? dto.ticker.toUpperCase() : existing.ticker,
        name: dto.name !== undefined ? dto.name : existing.name,
        asset_type: dto.asset_type !== undefined ? dto.asset_type : existing.asset_type,
        description: dto.description !== undefined ? dto.description : existing.description,
      },
    });
    return mapAsset(updated);
  }

  async delete(userId: string, id: string, tx?: DbClient): Promise<boolean> {
    const result = await this.client(tx).asset.deleteMany({
      where: { id, user_id: userId },
    });
    return result.count > 0;
  }
}
