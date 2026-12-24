import { AppError } from '../../../core/errors/app-error.js';
import {
  aggregatePassiveIncome,
  calculateDividendTotal,
  calculateEligiblePositionOnDate,
} from '../../../core/financial-engine/dividends.js';
import { prisma, runTransaction, type DbClient } from '../../../database/prisma.js';
import { CashTransactionRepository } from '../../finance/repositories/cash-transaction.repository.js';
import { AssetRepository } from '../../investments/repositories/asset.repository.js';
import { InvestmentTransactionRepository } from '../../investments/repositories/investment-transaction.repository.js';
import {
  DividendRepository,
  type DividendFilterOptions,
} from '../repositories/dividend.repository.js';
import type {
  DividendEventType,
  DividendPaymentStatus,
  DividendsHistoryResponse,
  DividendsUpcomingResponse,
  DividendWithAsset,
} from '../types/index.js';

export interface CreateDividendInput {
  asset_id: string;
  event_type: DividendEventType;
  amount_per_unit_cents: number;
  quantity_reference?: number;
  announcement_date?: string | null;
  com_date: string;
  ex_date?: string | null;
  payment_date: string;
  payment_status?: DividendPaymentStatus;
  notes?: string | null;
}

export interface UpdateDividendInput {
  asset_id?: string;
  event_type?: DividendEventType;
  amount_per_unit_cents?: number;
  quantity_reference?: number;
  announcement_date?: string | null;
  com_date?: string;
  ex_date?: string | null;
  payment_date?: string;
  payment_status?: DividendPaymentStatus;
  notes?: string | null;
}

export interface UpdateDividendStatusInput {
  payment_status: DividendPaymentStatus;
  payment_date?: string;
}

const EVENT_TYPE_LABELS: Record<DividendEventType, string> = {
  dividend: 'Dividendo',
  jcp: 'JCP',
  fii_yield: 'Rendimento FII',
  amortization: 'Amortização',
  other: 'Outro Provento',
};

export class DividendService {
  private readonly dividendRepo: DividendRepository;
  private readonly assetRepo: AssetRepository;
  private readonly txRepo: InvestmentTransactionRepository;
  private readonly cashTxRepo: CashTransactionRepository;

  constructor(db: DbClient = prisma) {
    this.dividendRepo = new DividendRepository(db);
    this.assetRepo = new AssetRepository(db);
    this.txRepo = new InvestmentTransactionRepository(db);
    this.cashTxRepo = new CashTransactionRepository(db);
  }

  private async ensureCashCreditForPaidDividend(
    userId: string,
    dividend: DividendWithAsset,
    tx: DbClient,
  ): Promise<void> {
    const existingCash = await this.cashTxRepo.findByReference(userId, 'dividend', dividend.id, tx);
    if (existingCash) {
      return;
    }

    const label = EVENT_TYPE_LABELS[dividend.event_type] ?? 'Provento';
    await this.cashTxRepo.create(
      userId,
      {
        transaction_type: 'inflow',
        amount_cents: dividend.total_amount_cents,
        transaction_date: dividend.payment_date,
        description: `${label} - ${dividend.ticker}`,
        reference_type: 'dividend',
        reference_id: dividend.id,
      },
      tx,
    );
  }

  async listDividends(
    userId: string,
    filters?: DividendFilterOptions,
  ): Promise<DividendWithAsset[]> {
    return this.dividendRepo.findAll(userId, filters);
  }

  async getDividendById(userId: string, id: string): Promise<DividendWithAsset> {
    const dividend = await this.dividendRepo.findById(userId, id);
    if (!dividend) {
      throw AppError.notFound('Provento não encontrado', 'DIVIDEND_NOT_FOUND');
    }
    return dividend;
  }

  async getUpcoming(
    userId: string,
    currentDate: string = new Date().toISOString().slice(0, 10),
    year?: number,
  ): Promise<DividendsUpcomingResponse> {
    const targetYear = year ?? Number(currentDate.slice(0, 4));
    const [dividends, allDividends] = await Promise.all([
      this.dividendRepo.findUpcoming(userId, currentDate),
      this.dividendRepo.findAll(userId, {}),
    ]);
    const metrics = aggregatePassiveIncome(allDividends, targetYear, currentDate);

    return {
      dividends,
      metrics,
    };
  }

  async getHistory(userId: string, year?: number): Promise<DividendsHistoryResponse> {
    const targetYear = year ?? new Date().getUTCFullYear();
    const [dividends, allYearDividends] = await Promise.all([
      this.dividendRepo.findHistory(userId, targetYear),
      this.dividendRepo.findAll(userId, { year: targetYear }),
    ]);
    const metrics = aggregatePassiveIncome(allYearDividends, targetYear);

    return {
      year: targetYear,
      dividends,
      metrics,
    };
  }

  async createDividend(userId: string, input: CreateDividendInput): Promise<DividendWithAsset> {
    const asset = await this.assetRepo.findById(userId, input.asset_id);
    if (!asset) {
      throw AppError.notFound('Ativo não encontrado', 'ASSET_NOT_FOUND');
    }

    let quantityReference = input.quantity_reference;
    if (quantityReference === undefined) {
      const transactions = await this.txRepo.findByAssetIdChronological(userId, input.asset_id);
      quantityReference = calculateEligiblePositionOnDate(transactions, input.com_date);

      if (quantityReference <= 0) {
        throw AppError.badRequest(
          `Não há posição elegível em custódia para ${asset.ticker} na data-com (${input.com_date}).`,
          'NO_ELIGIBLE_POSITION',
        );
      }
    }

    const totalAmountCents = calculateDividendTotal(input.amount_per_unit_cents, quantityReference);
    const paymentStatus: DividendPaymentStatus = input.payment_status ?? 'announced';

    return runTransaction(async (tx) => {
      const created = await this.dividendRepo.create(
        userId,
        {
          asset_id: input.asset_id,
          event_type: input.event_type,
          amount_per_unit_cents: input.amount_per_unit_cents,
          quantity_reference: quantityReference,
          total_amount_cents: totalAmountCents,
          announcement_date: input.announcement_date ?? null,
          com_date: input.com_date,
          ex_date: input.ex_date ?? null,
          payment_date: input.payment_date,
          payment_status: paymentStatus,
          notes: input.notes ?? null,
        },
        tx,
      );

      if (created.payment_status === 'paid') {
        await this.ensureCashCreditForPaidDividend(userId, created, tx);
      }

      return created;
    });
  }

  async updateDividend(
    userId: string,
    id: string,
    input: UpdateDividendInput,
  ): Promise<DividendWithAsset> {
    const existing = await this.dividendRepo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Provento não encontrado', 'DIVIDEND_NOT_FOUND');
    }

    if (input.asset_id && input.asset_id !== existing.asset_id) {
      const asset = await this.assetRepo.findById(userId, input.asset_id);
      if (!asset) {
        throw AppError.notFound('Ativo não encontrado', 'ASSET_NOT_FOUND');
      }
    }

    const nextAmountPerUnit = input.amount_per_unit_cents ?? existing.amount_per_unit_cents;
    const nextQuantity = input.quantity_reference ?? existing.quantity_reference;
    const nextTotal = calculateDividendTotal(nextAmountPerUnit, nextQuantity);

    return runTransaction(async (tx) => {
      const updated = await this.dividendRepo.update(
        userId,
        id,
        {
          ...input,
          total_amount_cents: nextTotal,
        },
        tx,
      );

      if (!updated) {
        throw AppError.notFound('Provento não encontrado', 'DIVIDEND_NOT_FOUND');
      }

      // Sincroniza crédito em caixa evitando duplicidade
      await this.cashTxRepo.deleteByReference(userId, 'dividend', id, tx);
      if (updated.payment_status === 'paid') {
        await this.ensureCashCreditForPaidDividend(userId, updated, tx);
      }

      return updated;
    });
  }

  async markAsPaid(userId: string, id: string, paymentDate?: string): Promise<DividendWithAsset> {
    return this.updateStatus(userId, id, { payment_status: 'paid', payment_date: paymentDate });
  }

  async updateStatus(
    userId: string,
    id: string,
    input: UpdateDividendStatusInput,
  ): Promise<DividendWithAsset> {
    const existing = await this.dividendRepo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Provento não encontrado', 'DIVIDEND_NOT_FOUND');
    }

    return runTransaction(async (tx) => {
      const updated = await this.dividendRepo.updateStatus(
        userId,
        id,
        input.payment_status,
        input.payment_date,
        tx,
      );

      if (!updated) {
        throw AppError.notFound('Provento não encontrado', 'DIVIDEND_NOT_FOUND');
      }

      if (updated.payment_status === 'paid') {
        await this.ensureCashCreditForPaidDividend(userId, updated, tx);
      } else {
        await this.cashTxRepo.deleteByReference(userId, 'dividend', id, tx);
      }

      return updated;
    });
  }

  async deleteDividend(userId: string, id: string): Promise<void> {
    const existing = await this.dividendRepo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Provento não encontrado', 'DIVIDEND_NOT_FOUND');
    }

    await runTransaction(async (tx) => {
      await this.cashTxRepo.deleteByReference(userId, 'dividend', id, tx);
      await this.dividendRepo.delete(userId, id, tx);
    });
  }
}
