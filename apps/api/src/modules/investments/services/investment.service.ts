import type { DatabaseSync } from 'node:sqlite';
import { Decimal } from 'decimal.js';
import { AppError } from '../../../core/errors/app-error.js';
import { calculatePositionAndAveragePrice } from '../../../core/financial-engine/average-price.js';
import {
  aggregatePortfolioMetrics,
  calculateUnrealizedPnl,
} from '../../../core/financial-engine/pnl.js';
import { getDatabase, runTransaction } from '../../../database/connection.js';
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

  constructor(private readonly db: DatabaseSync = getDatabase()) {
    this.assetRepo = new AssetRepository(db);
    this.priceRepo = new AssetPriceRepository(db);
    this.txRepo = new InvestmentTransactionRepository(db);
    this.positionRepo = new InvestmentPositionRepository(db);
    this.cashTxRepo = new CashTransactionRepository(db);
  }

  // --- Assets ---

  listAssets(filters?: AssetFilterOptions): Asset[] {
    return this.assetRepo.findAll(filters);
  }

  getAssetById(id: string): {
    asset: Asset;
    position: InvestmentPosition | null;
    latest_price_cents: number | null;
    latest_price_date: string | null;
  } {
    const asset = this.assetRepo.findById(id);
    if (!asset) {
      throw AppError.notFound('Ativo não encontrado', 'ASSET_NOT_FOUND');
    }

    const position = this.positionRepo.findByAssetId(id);
    const latestPrice = this.priceRepo.findLatestByAssetId(id);

    return {
      asset,
      position,
      latest_price_cents: latestPrice?.price_cents ?? null,
      latest_price_date: latestPrice?.reference_date ?? null,
    };
  }

  createAsset(dto: CreateAssetDTO): Asset {
    const existing = this.assetRepo.findByTicker(dto.ticker);
    if (existing) {
      throw AppError.conflict(`Ativo com ticker "${dto.ticker.toUpperCase()}" já existe`, 'TICKER_ALREADY_EXISTS');
    }
    return this.assetRepo.create(dto);
  }

  updateAsset(id: string, dto: UpdateAssetDTO): Asset {
    const existing = this.assetRepo.findById(id);
    if (!existing) {
      throw AppError.notFound('Ativo não encontrado', 'ASSET_NOT_FOUND');
    }

    if (dto.ticker) {
      const byTicker = this.assetRepo.findByTicker(dto.ticker);
      if (byTicker && byTicker.id !== id) {
        throw AppError.conflict(
          `Outro ativo já utiliza o ticker "${dto.ticker.toUpperCase()}"`,
          'TICKER_ALREADY_EXISTS',
        );
      }
    }

    const updated = this.assetRepo.update(id, dto);
    if (!updated) {
      throw AppError.notFound('Ativo não encontrado', 'ASSET_NOT_FOUND');
    }
    return updated;
  }

  deleteAsset(id: string): void {
    const existing = this.assetRepo.findById(id);
    if (!existing) {
      throw AppError.notFound('Ativo não encontrado', 'ASSET_NOT_FOUND');
    }

    try {
      this.assetRepo.delete(id);
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('FOREIGN KEY constraint failed')) {
        throw AppError.conflict(
          'Ativo possui operações registradas e não pode ser excluído',
          'ASSET_HAS_TRANSACTIONS',
        );
      }
      throw error;
    }
  }

  // --- Transactions ---

  listTransactions(filters?: InvestmentTransactionFilterOptions): InvestmentTransactionWithAsset[] {
    return this.txRepo.findAll(filters);
  }

  recordTransaction(input: RecordTransactionInput): RecordTransactionResult {
    const asset = this.assetRepo.findById(input.asset_id);
    if (!asset) {
      throw AppError.notFound('Ativo não encontrado', 'ASSET_NOT_FOUND');
    }

    return runTransaction(() => {
      const transaction = this.txRepo.create({
        asset_id: input.asset_id,
        transaction_type: input.transaction_type,
        quantity: input.quantity,
        unit_price_cents: input.unit_price_cents,
        fees_cents: input.fees_cents ?? 0,
        transaction_date: input.transaction_date,
        notes: input.notes ?? null,
      });

      const allAssetTx = this.txRepo.findByAssetIdChronological(input.asset_id);
      const calculated = calculatePositionAndAveragePrice(allAssetTx);

      const position = this.positionRepo.upsertPosition({
        asset_id: input.asset_id,
        quantity: calculated.quantity,
        average_price_cents: calculated.average_price_cents,
        total_cost_cents: calculated.total_cost_cents,
        realized_pnl_cents: calculated.realized_pnl_cents,
      });

      if (input.record_cash_transaction) {
        const qty = new Decimal(transaction.quantity);
        const unitPrice = new Decimal(transaction.unit_price_cents);
        const fees = new Decimal(transaction.fees_cents);

        const cashAmountCents =
          transaction.transaction_type === 'buy'
            ? qty.times(unitPrice).plus(fees).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()
            : qty.times(unitPrice).minus(fees).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();

        if (cashAmountCents > 0) {
          this.cashTxRepo.create({
            transaction_type:
              transaction.transaction_type === 'buy'
                ? 'investment_deposit'
                : 'investment_withdrawal',
            amount_cents: cashAmountCents,
            transaction_date: transaction.transaction_date,
            description:
              transaction.transaction_type === 'buy'
                ? `Compra ${asset.ticker} (${transaction.quantity})`
                : `Venda ${asset.ticker} (${transaction.quantity})`,
            reference_type: 'investment',
            reference_id: transaction.id,
          });
        }
      }

      return { transaction, position };
    }, this.db);
  }

  updateTransaction(
    id: string,
    input: { transaction_date?: string; fees_cents?: number; notes?: string | null },
  ): { transaction: InvestmentTransaction; position: InvestmentPosition } {
    const existing = this.txRepo.findById(id);
    if (!existing) {
      throw AppError.notFound('Operação de investimento não encontrada', 'TRANSACTION_NOT_FOUND');
    }

    const asset = this.assetRepo.findById(existing.asset_id);
    if (!asset) {
      throw AppError.notFound('Ativo não encontrado', 'ASSET_NOT_FOUND');
    }

    return runTransaction(() => {
      const updated = this.txRepo.update(id, input);
      if (!updated) {
        throw AppError.notFound('Operação de investimento não encontrada', 'TRANSACTION_NOT_FOUND');
      }

      const chronologicalTx = this.txRepo.findByAssetIdChronological(existing.asset_id);
      const calculated = calculatePositionAndAveragePrice(chronologicalTx);

      const position = this.positionRepo.upsertPosition({
        asset_id: existing.asset_id,
        quantity: calculated.quantity,
        average_price_cents: calculated.average_price_cents,
        total_cost_cents: calculated.total_cost_cents,
        realized_pnl_cents: calculated.realized_pnl_cents,
      });

      const hadCashTx = this.db
        .prepare(`SELECT id FROM cash_transactions WHERE reference_type = 'investment' AND reference_id = ? LIMIT 1`)
        .get(id) as { id: string } | undefined;

      if (hadCashTx) {
        this.cashTxRepo.deleteByReference('investment', id);
        const qty = new Decimal(updated.quantity);
        const unitPrice = new Decimal(updated.unit_price_cents);
        const fees = new Decimal(updated.fees_cents);
        const cashAmountCents =
          updated.transaction_type === 'buy'
            ? qty.times(unitPrice).plus(fees).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()
            : qty.times(unitPrice).minus(fees).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();

        if (cashAmountCents > 0) {
          this.cashTxRepo.create({
            transaction_type:
              updated.transaction_type === 'buy' ? 'investment_deposit' : 'investment_withdrawal',
            amount_cents: cashAmountCents,
            transaction_date: updated.transaction_date,
            description:
              updated.transaction_type === 'buy'
                ? `Compra ${asset.ticker} (${updated.quantity})`
                : `Venda ${asset.ticker} (${updated.quantity})`,
            reference_type: 'investment',
            reference_id: updated.id,
          });
        }
      }

      return { transaction: updated, position };
    }, this.db);
  }

  deleteTransaction(id: string): { deleted: boolean; position: InvestmentPosition } {
    const existing = this.txRepo.findById(id);
    if (!existing) {
      throw AppError.notFound('Operação de investimento não encontrada', 'TRANSACTION_NOT_FOUND');
    }

    return runTransaction(() => {
      this.txRepo.delete(id);

      const remainingTx = this.txRepo.findByAssetIdChronological(existing.asset_id);
      const calculated = calculatePositionAndAveragePrice(remainingTx);

      const position = this.positionRepo.upsertPosition({
        asset_id: existing.asset_id,
        quantity: calculated.quantity,
        average_price_cents: calculated.average_price_cents,
        total_cost_cents: calculated.total_cost_cents,
        realized_pnl_cents: calculated.realized_pnl_cents,
      });

      this.cashTxRepo.deleteByReference('investment', id);

      return { deleted: true, position };
    }, this.db);
  }

  // --- Portfolio ---

  getPortfolio(): PortfolioResponse {
    const allPositions = this.positionRepo.findAll();
    const assets = this.assetRepo.findAll();
    const latestPrices = this.priceRepo.findLatestForAllAssets();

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
