import type { DatabaseSync } from 'node:sqlite';
import { AppError } from '../../../core/errors/app-error.js';
import {
  aggregatePassiveIncome,
  calculateDividendTotal,
  calculateEligiblePositionOnDate,
} from '../../../core/financial-engine/dividends.js';
import { getDatabase, runTransaction } from '../../../database/connection.js';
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

  constructor(private readonly db: DatabaseSync = getDatabase()) {
    this.dividendRepo = new DividendRepository(db);
    this.assetRepo = new AssetRepository(db);
    this.txRepo = new InvestmentTransactionRepository(db);
    this.cashTxRepo = new CashTransactionRepository(db);
  }

  private ensureCashCreditForPaidDividend(dividend: DividendWithAsset): void {
    const existingCash = this.cashTxRepo.findByReference('dividend', dividend.id);
    if (existingCash) {
      return;
    }

    const label = EVENT_TYPE_LABELS[dividend.event_type] ?? 'Provento';
    this.cashTxRepo.create({
      transaction_type: 'inflow',
      amount_cents: dividend.total_amount_cents,
      transaction_date: dividend.payment_date,
      description: `${label} - ${dividend.ticker}`,
      reference_type: 'dividend',
      reference_id: dividend.id,
    });
  }

  listDividends(filters?: DividendFilterOptions): DividendWithAsset[] {
    return this.dividendRepo.findAll(filters);
  }

  getDividendById(id: string): DividendWithAsset {
    const dividend = this.dividendRepo.findById(id);
    if (!dividend) {
      throw AppError.notFound('Provento não encontrado', 'DIVIDEND_NOT_FOUND');
    }
    return dividend;
  }

  getUpcoming(
    currentDate: string = new Date().toISOString().slice(0, 10),
    year?: number,
  ): DividendsUpcomingResponse {
    const targetYear = year ?? Number(currentDate.slice(0, 4));
    const dividends = this.dividendRepo.findUpcoming(currentDate);
    const allDividends = this.dividendRepo.findAll({});
    const metrics = aggregatePassiveIncome(allDividends, targetYear, currentDate);

    return {
      dividends,
      metrics,
    };
  }

  getHistory(year?: number): DividendsHistoryResponse {
    const targetYear = year ?? new Date().getUTCFullYear();
    const dividends = this.dividendRepo.findHistory(targetYear);
    const allYearDividends = this.dividendRepo.findAll({ year: targetYear });
    const metrics = aggregatePassiveIncome(allYearDividends, targetYear);

    return {
      year: targetYear,
      dividends,
      metrics,
    };
  }

  createDividend(input: CreateDividendInput): DividendWithAsset {
    const asset = this.assetRepo.findById(input.asset_id);
    if (!asset) {
      throw AppError.notFound('Ativo não encontrado', 'ASSET_NOT_FOUND');
    }

    let quantityReference = input.quantity_reference;
    if (quantityReference === undefined) {
      const transactions = this.txRepo.findByAssetIdChronological(input.asset_id);
      quantityReference = calculateEligiblePositionOnDate(transactions, input.com_date);

      if (quantityReference <= 0) {
        throw AppError.badRequest(
          `Não há posição elegível em custódia para ${asset.ticker} na data-com (${input.com_date}).`,
          'NO_ELIGIBLE_POSITION',
        );
      }
    }

    const totalAmountCents = calculateDividendTotal(
      input.amount_per_unit_cents,
      quantityReference,
    );
    const paymentStatus: DividendPaymentStatus = input.payment_status ?? 'announced';

    return runTransaction(() => {
      const created = this.dividendRepo.create({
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
      });

      if (created.payment_status === 'paid') {
        this.ensureCashCreditForPaidDividend(created);
      }

      return created;
    }, this.db);
  }

  updateDividend(id: string, input: UpdateDividendInput): DividendWithAsset {
    const existing = this.dividendRepo.findById(id);
    if (!existing) {
      throw AppError.notFound('Provento não encontrado', 'DIVIDEND_NOT_FOUND');
    }

    if (input.asset_id && input.asset_id !== existing.asset_id) {
      const asset = this.assetRepo.findById(input.asset_id);
      if (!asset) {
        throw AppError.notFound('Ativo não encontrado', 'ASSET_NOT_FOUND');
      }
    }

    const nextAmountPerUnit = input.amount_per_unit_cents ?? existing.amount_per_unit_cents;
    const nextQuantity = input.quantity_reference ?? existing.quantity_reference;
    const nextTotal = calculateDividendTotal(nextAmountPerUnit, nextQuantity);

    return runTransaction(() => {
      const updated = this.dividendRepo.update(id, {
        ...input,
        total_amount_cents: nextTotal,
      });

      if (!updated) {
        throw AppError.notFound('Provento não encontrado', 'DIVIDEND_NOT_FOUND');
      }

      // Sincroniza crédito em caixa evitando duplicidade
      this.cashTxRepo.deleteByReference('dividend', id);
      if (updated.payment_status === 'paid') {
        this.ensureCashCreditForPaidDividend(updated);
      }

      return updated;
    }, this.db);
  }

  markAsPaid(id: string, paymentDate?: string): DividendWithAsset {
    return this.updateStatus(id, { payment_status: 'paid', payment_date: paymentDate });
  }

  updateStatus(id: string, input: UpdateDividendStatusInput): DividendWithAsset {
    const existing = this.dividendRepo.findById(id);
    if (!existing) {
      throw AppError.notFound('Provento não encontrado', 'DIVIDEND_NOT_FOUND');
    }

    return runTransaction(() => {
      const updated = this.dividendRepo.updateStatus(
        id,
        input.payment_status,
        input.payment_date,
      );

      if (!updated) {
        throw AppError.notFound('Provento não encontrado', 'DIVIDEND_NOT_FOUND');
      }

      if (updated.payment_status === 'paid') {
        this.ensureCashCreditForPaidDividend(updated);
      } else {
        this.cashTxRepo.deleteByReference('dividend', id);
      }

      return updated;
    }, this.db);
  }

  deleteDividend(id: string): void {
    const existing = this.dividendRepo.findById(id);
    if (!existing) {
      throw AppError.notFound('Provento não encontrado', 'DIVIDEND_NOT_FOUND');
    }

    runTransaction(() => {
      this.cashTxRepo.deleteByReference('dividend', id);
      this.dividendRepo.delete(id);
    }, this.db);
  }
}
