import { AppError } from '../../../core/errors/app-error.js';
import { prisma, type DbClient } from '../../../database/prisma.js';
import { AssetPriceRepository } from '../repositories/asset-price.repository.js';
import { AssetRepository } from '../repositories/asset.repository.js';
import type { AssetPrice } from '../types/index.js';

export interface UpdateManualPriceInput {
  price_cents: number;
  reference_date?: string;
}

export class QuoteService {
  private readonly assetRepo: AssetRepository;
  private readonly priceRepo: AssetPriceRepository;

  constructor(db: DbClient = prisma) {
    this.assetRepo = new AssetRepository(db);
    this.priceRepo = new AssetPriceRepository(db);
  }

  async updateManualPrice(
    userId: string,
    assetId: string,
    input: UpdateManualPriceInput,
  ): Promise<AssetPrice> {
    const asset = await this.assetRepo.findById(userId, assetId);
    if (!asset) {
      throw AppError.notFound('Ativo não encontrado', 'ASSET_NOT_FOUND');
    }

    const referenceDate = input.reference_date ?? new Date().toISOString().slice(0, 10);

    return this.priceRepo.upsertPrice(userId, {
      asset_id: assetId,
      price_cents: input.price_cents,
      reference_date: referenceDate,
      source: 'manual',
    });
  }

  async getPriceHistory(userId: string, assetId: string, limit?: number): Promise<AssetPrice[]> {
    const asset = await this.assetRepo.findById(userId, assetId);
    if (!asset) {
      throw AppError.notFound('Ativo não encontrado', 'ASSET_NOT_FOUND');
    }

    return this.priceRepo.findHistoryByAssetId(userId, assetId, limit);
  }
}
