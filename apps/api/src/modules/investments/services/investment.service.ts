import { Prisma } from '@prisma/client';
import { Decimal } from 'decimal.js';
import { AppError } from '../../../core/errors/app-error.js';
import { calculatePositionAndAveragePrice } from '../../../core/financial-engine/average-price.js';
import {
  aggregatePortfolioMetrics,
  calculateUnrealizedPnl,
} from '../../../core/financial-engine/pnl.js';
import { prisma, runTransaction, type DbClient } from '../../../database/prisma.js';
import { CashTransactionRepository } from '../../finance/repositories/cash-transaction.repository.js';
import { AssetPriceRepository } from '../repositories/asset-price.repository.js';
import {
  AssetRepository,
  type AssetFilterOptions,
  type CreateAssetDTO,
  type UpdateAssetDTO,
} from '../repositories/asset.repository.js';
import { InvestmentPositionRepository } from '../repositories/investment-position.repository.js';
import {
  InvestmentTransactionRepository,
  type CreateInvestmentTransactionDTO,
  type InvestmentTransactionFilterOptions,
} from '../repositories/investment-transaction.repository.js';
import type {
  Asset,
  InvestmentPosition,
  InvestmentTransaction,
  InvestmentTransactionWithAsset,
  PortfolioItem,
  PortfolioResponse,
} from '../types/index.js';

export interface RecordTransactionInput extends CreateInvestmentTransactionDTO {
  record_cash_transaction?: boolean;
}

export interface RecordTransactionResult {
  transaction: InvestmentTransaction;
  position: InvestmentPosition;
}

export class InvestmentService {
  private readonly assetRepo: AssetRepository;
  private readonly priceRepo: AssetPriceRepository;
  private readonly txRepo: InvestmentTransactionRepository;
  private readonly positionRepo: InvestmentPositionRepository;
  private readonly cashTxRepo: CashTransactionRepository;

  constructor(db: DbClient = prisma) {
    this.assetRepo = new AssetRepository(db);
    this.priceRepo = new AssetPriceRepository(db);
    this.txRepo = new InvestmentTransactionRepository(db);
    this.positionRepo = new InvestmentPositionRepository(db);
    this.cashTxRepo = new CashTransactionRepository(db);
  }

  // --- Assets ---

  async listAssets(userId: string, filters?: AssetFilterOptions): Promise<Asset[]> {
    return this.assetRepo.findAll(userId, filters);
  }

  async getAssetById(
    userId: string,
    id: string,
  ): Promise<{
    asset: Asset;
    position: InvestmentPosition | null;
    latest_price_cents: number | null;
    latest_price_date: string | null;
  }> {
    const asset = await this.assetRepo.findById(userId, id);
    if (!asset) {
      throw AppError.notFound('Ativo não encontrado', 'ASSET_NOT_FOUND');
    }

    const [position, latestPrice] = await Promise.all([
      this.positionRepo.findByAssetId(userId, id),
      this.priceRepo.findLatestByAssetId(userId, id),
    ]);

    return {
      asset,
      position,
      latest_price_cents: latestPrice?.price_cents ?? null,
      latest_price_date: latestPrice?.reference_date ?? null,
    };
  }

  async createAsset(userId: string, dto: CreateAssetDTO): Promise<Asset> {
    const existing = await this.assetRepo.findByTicker(userId, dto.ticker);
    if (existing) {
      throw AppError.conflict(
        `Ativo com ticker "${dto.ticker.toUpperCase()}" já existe`,
        'TICKER_ALREADY_EXISTS',
      );
    }
    return this.assetRepo.create(userId, dto);
  }

  async updateAsset(userId: string, id: string, dto: UpdateAssetDTO): Promise<Asset> {
    const existing = await this.assetRepo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Ativo não encontrado', 'ASSET_NOT_FOUND');
    }

    if (dto.ticker) {
      const byTicker = await this.assetRepo.findByTicker(userId, dto.ticker);
      if (byTicker && byTicker.id !== id) {
        throw AppError.conflict(
          `Outro ativo já utiliza o ticker "${dto.ticker.toUpperCase()}"`,
          'TICKER_ALREADY_EXISTS',
        );
      }
    }

    const updated = await this.assetRepo.update(userId, id, dto);
    if (!updated) {
      throw AppError.notFound('Ativo não encontrado', 'ASSET_NOT_FOUND');
    }
    return updated;
  }

  async deleteAsset(userId: string, id: string): Promise<void> {
    const existing = await this.assetRepo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Ativo não encontrado', 'ASSET_NOT_FOUND');
    }

    try {
      await this.assetRepo.delete(userId, id);
    } catch (error) {
      const isForeignKeyError =
        (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') ||
        (error instanceof Error &&
          (error.message.includes('FOREIGN KEY constraint failed') ||
            error.message.includes('violates foreign key constraint')));
      if (isForeignKeyError) {
        throw AppError.conflict(
          'Ativo possui operações registradas e não pode ser excluído',
          'ASSET_HAS_TRANSACTIONS',
        );
      }
      throw error;
    }
  }

  // --- Transactions ---

  async listTransactions(
    userId: string,
    filters?: InvestmentTransactionFilterOptions,
  ): Promise<InvestmentTransactionWithAsset[]> {
    return this.txRepo.findAll(userId, filters);
  }

  private async recordInvestmentCashTransaction(
    userId: string,
    transaction: InvestmentTransaction,
    ticker: string,
    tx: DbClient,
  ): Promise<void> {
    const qty = new Decimal(transaction.quantity);
    const unitPrice = new Decimal(transaction.unit_price_cents);
    const fees = new Decimal(transaction.fees_cents);

    const cashAmountCents =
      transaction.transaction_type === 'buy'
        ? qty.times(unitPrice).plus(fees).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()
        : qty.times(unitPrice).minus(fees).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();

    if (cashAmountCents > 0) {
      await this.cashTxRepo.create(
        userId,
        {
          transaction_type:
            transaction.transaction_type === 'buy'
              ? 'investment_deposit'
              : 'investment_withdrawal',
          amount_cents: cashAmountCents,
          transaction_date: transaction.transaction_date,
          description:
            transaction.transaction_type === 'buy'
              ? `Compra ${ticker} (${transaction.quantity})`
              : `Venda ${ticker} (${transaction.quantity})`,
          reference_type: 'investment',
          reference_id: transaction.id,
        },
        tx,
      );
    }
  }

  async recordTransaction(
    userId: string,
    input: RecordTransactionInput,
  ): Promise<RecordTransactionResult> {
    const asset = await this.assetRepo.findById(userId, input.asset_id);
    if (!asset) {
      throw AppError.notFound('Ativo não encontrado', 'ASSET_NOT_FOUND');
    }

    return runTransaction(async (tx) => {
      const transaction = await this.txRepo.create(
        userId,
        {
          asset_id: input.asset_id,
          transaction_type: input.transaction_type,
          quantity: input.quantity,
          unit_price_cents: input.unit_price_cents,
          fees_cents: input.fees_cents ?? 0,
          transaction_date: input.transaction_date,
          notes: input.notes ?? null,
        },
        tx,
      );

      const allAssetTx = await this.txRepo.findByAssetIdChronological(userId, input.asset_id, tx);
      const calculated = calculatePositionAndAveragePrice(allAssetTx);

      const position = await this.positionRepo.upsertPosition(
        userId,
        {
          asset_id: input.asset_id,
          quantity: calculated.quantity,
          average_price_cents: calculated.average_price_cents,
          total_cost_cents: calculated.total_cost_cents,
          realized_pnl_cents: calculated.realized_pnl_cents,
        },
        tx,
      );

      if (input.record_cash_transaction) {
        await this.recordInvestmentCashTransaction(userId, transaction, asset.ticker, tx);
      }

      return { transaction, position };
    });
  }

  async updateTransaction(
    userId: string,
    id: string,
    input: { transaction_date?: string; fees_cents?: number; notes?: string | null },
  ): Promise<{ transaction: InvestmentTransaction; position: InvestmentPosition }> {
    const existing = await this.txRepo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Operação de investimento não encontrada', 'TRANSACTION_NOT_FOUND');
    }

    const asset = await this.assetRepo.findById(userId, existing.asset_id);
    if (!asset) {
      throw AppError.notFound('Ativo não encontrado', 'ASSET_NOT_FOUND');
    }

    return runTransaction(async (tx) => {
      const updated = await this.txRepo.update(userId, id, input, tx);
      if (!updated) {
        throw AppError.notFound('Operação de investimento não encontrada', 'TRANSACTION_NOT_FOUND');
      }

      const chronologicalTx = await this.txRepo.findByAssetIdChronological(
        userId,
        existing.asset_id,
        tx,
      );
      const calculated = calculatePositionAndAveragePrice(chronologicalTx);

      const position = await this.positionRepo.upsertPosition(
        userId,
        {
          asset_id: existing.asset_id,
          quantity: calculated.quantity,
          average_price_cents: calculated.average_price_cents,
          total_cost_cents: calculated.total_cost_cents,
          realized_pnl_cents: calculated.realized_pnl_cents,
        },
        tx,
      );

      const hadCashTx = await this.cashTxRepo.findByReference(userId, 'investment', id, tx);

      if (hadCashTx) {
        await this.cashTxRepo.deleteByReference(userId, 'investment', id, tx);
        await this.recordInvestmentCashTransaction(userId, updated, asset.ticker, tx);
      }

      return { transaction: updated, position };
    });
  }

  async deleteTransaction(
    userId: string,
    id: string,
  ): Promise<{ deleted: boolean; position: InvestmentPosition }> {
    const existing = await this.txRepo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Operação de investimento não encontrada', 'TRANSACTION_NOT_FOUND');
    }

    return runTransaction(async (tx) => {
      await this.txRepo.delete(userId, id, tx);

      const remainingTx = await this.txRepo.findByAssetIdChronological(
        userId,
        existing.asset_id,
        tx,
      );
      const calculated = calculatePositionAndAveragePrice(remainingTx);

      const position = await this.positionRepo.upsertPosition(
        userId,
        {
          asset_id: existing.asset_id,
          quantity: calculated.quantity,
          average_price_cents: calculated.average_price_cents,
          total_cost_cents: calculated.total_cost_cents,
          realized_pnl_cents: calculated.realized_pnl_cents,
        },
        tx,
      );

      await this.cashTxRepo.deleteByReference(userId, 'investment', id, tx);

      return { deleted: true, position };
    });
  }

  // --- Portfolio ---

  async getPortfolio(userId: string): Promise<PortfolioResponse> {
    const [allPositions, assets, latestPrices] = await Promise.all([
      this.positionRepo.findAll(userId),
      this.assetRepo.findAll(userId),
      this.priceRepo.findLatestForAllAssets(userId),
    ]);

    const assetMap = new Map(assets.map((a) => [a.id, a]));
    const priceMap = new Map(latestPrices.map((p) => [p.asset_id, p]));

    const openPositions = allPositions.filter((p) => p.quantity > 0);

    const metrics = aggregatePortfolioMetrics(
      allPositions.map((pos) => {
        const latest = priceMap.get(pos.asset_id);
        return {
          quantity: pos.quantity,
          average_price_cents: pos.average_price_cents,
          current_price_cents: latest ? latest.price_cents : null,
          realized_pnl_cents: pos.realized_pnl_cents,
        };
      }),
    );

    const totalMarketDec = new Decimal(metrics.total_market_value_cents);

    const items: PortfolioItem[] = [];
    for (const pos of openPositions) {
      const asset = assetMap.get(pos.asset_id);
      if (!asset) continue;

      const latest = priceMap.get(pos.asset_id) ?? null;
      const referencePriceCents = latest ? latest.price_cents : pos.average_price_cents;

      const unrealized = calculateUnrealizedPnl({
        quantity: pos.quantity,
        average_price_cents: pos.average_price_cents,
        current_price_cents: referencePriceCents,
      });

      const allocationPercent = totalMarketDec.gt(0)
        ? new Decimal(unrealized.market_value_cents)
            .dividedBy(totalMarketDec)
            .times(100)
            .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
            .toNumber()
        : 0;

      items.push({
        asset,
        quantity: pos.quantity,
        average_price_cents: pos.average_price_cents,
        total_cost_cents: pos.total_cost_cents,
        current_price_cents: latest ? latest.price_cents : null,
        price_reference_date: latest ? latest.reference_date : null,
        price_source: latest ? latest.source : null,
        market_value_cents: unrealized.market_value_cents,
        unrealized_pnl_cents: unrealized.unrealized_pnl_cents,
        unrealized_pnl_percent: unrealized.unrealized_pnl_percent,
        realized_pnl_cents: pos.realized_pnl_cents,
        allocation_percent: allocationPercent,
      });
    }

    items.sort((a, b) => b.market_value_cents - a.market_value_cents);

    return {
      summary: {
        ...metrics,
        assets_count: items.length,
      },
      positions: items,
    };
  }
}
