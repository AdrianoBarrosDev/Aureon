import { AppError } from '../../../core/errors/app-error.js';
import { calculateFixedIncomeValuation } from '../../../core/financial-engine/business-days.js';
import { prisma, runTransaction, type DbClient } from '../../../database/prisma.js';
import { CashTransactionRepository } from '../../finance/repositories/cash-transaction.repository.js';
import {
  FixedIncomeRepository,
  type CreateFixedIncomeDTO,
  type FixedIncomeInvestment,
} from '../repositories/fixed-income.repository.js';

export interface FixedIncomeItemView extends FixedIncomeInvestment {
  business_days: number;
  current_value_cents: number;
  yield_cents: number;
  yield_percent: number;
}

export interface FixedIncomeListResponse {
  items: FixedIncomeItemView[];
  summary: {
    total_principal_cents: number;
    total_current_value_cents: number;
    total_yield_cents: number;
    count: number;
  };
  settings: {
    cdi_annual_rate: number;
  };
}

const DEFAULT_CDI_RATE = 14.15;

export class FixedIncomeService {
  private readonly repo: FixedIncomeRepository;
  private readonly cashTxRepo: CashTransactionRepository;

  constructor(db: DbClient = prisma) {
    this.repo = new FixedIncomeRepository(db);
    this.cashTxRepo = new CashTransactionRepository(db);
  }

  async getCdiAnnualRate(userId: string): Promise<number> {
    const raw = await this.repo.getSetting(userId, 'cdi_annual_rate');
    const parsed = raw ? Number(raw) : DEFAULT_CDI_RATE;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_CDI_RATE;
  }

  async updateSettings(userId: string, cdiAnnualRate: number): Promise<{ cdi_annual_rate: number }> {
    await this.repo.setSetting(userId, 'cdi_annual_rate', String(cdiAnnualRate));
    return { cdi_annual_rate: cdiAnnualRate };
  }

  async list(
    userId: string,
    referenceDate: string = new Date().toISOString().slice(0, 10),
  ): Promise<FixedIncomeListResponse> {
    const [cdiAnnualRate, rows] = await Promise.all([
      this.getCdiAnnualRate(userId),
      this.repo.findAll(userId),
    ]);

    let totalPrincipal = 0;
    let totalCurrent = 0;

    const items: FixedIncomeItemView[] = rows.map((row) => {
      const valuation = calculateFixedIncomeValuation(
        {
          principal_cents: row.principal_cents,
          indexer: row.indexer,
          rate_value: row.rate_value,
          application_date: row.application_date,
          maturity_date: row.maturity_date,
        },
        cdiAnnualRate,
        referenceDate,
      );

      totalPrincipal += row.principal_cents;
      totalCurrent += valuation.current_value_cents;

      return {
        ...row,
        ...valuation,
      };
    });

    return {
      items,
      summary: {
        total_principal_cents: totalPrincipal,
        total_current_value_cents: totalCurrent,
        total_yield_cents: totalCurrent - totalPrincipal,
        count: items.length,
      },
      settings: {
        cdi_annual_rate: cdiAnnualRate,
      },
    };
  }

  async create(
    userId: string,
    dto: CreateFixedIncomeDTO & { record_cash_transaction?: boolean },
  ): Promise<FixedIncomeInvestment> {
    return runTransaction(async (tx) => {
      const created = await this.repo.create(userId, dto, tx);
      if (dto.record_cash_transaction !== false) {
        await this.cashTxRepo.create(
          userId,
          {
            transaction_type: 'investment_deposit',
            amount_cents: created.principal_cents,
            transaction_date: created.application_date,
            description: `Aplicação Renda Fixa: ${created.name}`,
            reference_type: 'investment',
            reference_id: created.id,
          },
          tx,
        );
      }
      return created;
    });
  }

  async redeem(
    userId: string,
    id: string,
    dto: { yield_cents: number; redeem_date?: string },
  ): Promise<{ redeemed: boolean; total_amount_cents: number }> {
    const existing = await this.repo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Investimento de renda fixa não encontrado', 'FIXED_INCOME_NOT_FOUND');
    }

    const totalAmountCents = existing.principal_cents + dto.yield_cents;
    if (totalAmountCents <= 0) {
      throw AppError.badRequest(
        'Valor total de resgate deve ser maior que zero',
        'INVALID_REDEEM_AMOUNT',
      );
    }

    const redeemDate = dto.redeem_date || new Date().toISOString().slice(0, 10);

    await runTransaction(async (tx) => {
      await this.cashTxRepo.create(
        userId,
        {
          transaction_type: 'investment_withdrawal',
          amount_cents: totalAmountCents,
          transaction_date: redeemDate,
          description: `Resgate Renda Fixa: ${existing.name}`,
          reference_type: 'investment',
          reference_id: existing.id,
        },
        tx,
      );
      await this.repo.delete(userId, id, tx);
    });

    return { redeemed: true, total_amount_cents: totalAmountCents };
  }

  async delete(userId: string, id: string): Promise<{ deleted: boolean }> {
    const existing = await this.repo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Investimento de renda fixa não encontrado', 'FIXED_INCOME_NOT_FOUND');
    }

    await runTransaction(async (tx) => {
      await this.cashTxRepo.deleteByReference(userId, 'investment', id, tx);
      await this.repo.delete(userId, id, tx);
    });

    return { deleted: true };
  }
}
