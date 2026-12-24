import { Decimal } from 'decimal.js';
import { calculatePositionAndAveragePrice } from '../../../core/financial-engine/average-price.js';
import { calculateFixedIncomeValuation } from '../../../core/financial-engine/business-days.js';
import { calculateAvailableCash } from '../../../core/financial-engine/cash-flow.js';
import {
  calculateNetExternalContributions,
  calculatePatrimonyGrowthDecomposition,
  consolidateTotalPatrimony,
} from '../../../core/financial-engine/patrimony.js';
import { prisma, type DbClient } from '../../../database/prisma.js';
import { CreditCardRepository } from '../../credit-cards/repositories/credit-card.repository.js';
import { DividendService } from '../../dividends/services/dividend.service.js';
import { CashTransactionRepository } from '../../finance/repositories/cash-transaction.repository.js';
import { CategoryRepository } from '../../finance/repositories/category.repository.js';
import { ExpenseRepository } from '../../finance/repositories/expense.repository.js';
import { IncomeRepository } from '../../finance/repositories/income.repository.js';
import { FinanceService } from '../../finance/services/finance.service.js';
import { AssetPriceRepository } from '../../investments/repositories/asset-price.repository.js';
import { FixedIncomeRepository } from '../../investments/repositories/fixed-income.repository.js';
import { InvestmentTransactionRepository } from '../../investments/repositories/investment-transaction.repository.js';
import { FixedIncomeService } from '../../investments/services/fixed-income.service.js';
import { InvestmentService } from '../../investments/services/investment.service.js';
import { SnapshotRepository } from '../repositories/snapshot.repository.js';
import type {
  DashboardAllocationItem,
  DashboardEventsResponse,
  DashboardEvolutionPoint,
  DashboardEvolutionResponse,
  DashboardPeriod,
  DashboardSummaryResponse,
  DashboardTopAssetItem,
  DashboardUpcomingEvent,
  UpcomingDividendEvent,
  UpcomingExpenseEvent,
} from '../types/index.js';

const ASSET_TYPE_LABELS: Record<string, string> = {
  stock: 'Ações',
  fii: 'FIIs',
  etf: 'ETFs',
  fixed_income: 'Renda Fixa',
  crypto: 'Criptoativos',
  bdr: 'BDRs',
  other: 'Outros',
};

function parseIsoParts(isoDate: string): [number, number, number] {
  const parts = isoDate.split('-').map(Number);
  return [parts[0] ?? 1970, parts[1] ?? 1, parts[2] ?? 1];
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = parseIsoParts(isoDate);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function subtractMonthsIso(isoDate: string, months: number): string {
  const [y, m, d] = parseIsoParts(isoDate);
  const dt = new Date(Date.UTC(y, m - 1 - months, d));
  return dt.toISOString().slice(0, 10);
}

function diffDaysIso(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = parseIsoParts(fromIso);
  const [ty, tm, td] = parseIsoParts(toIso);
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.round((toMs - fromMs) / (1000 * 60 * 60 * 24));
}

function formatShortDateLabel(isoDate: string): string {
  const [, month, day] = isoDate.split('-');
  return `${day}/${month}`;
}

export class DashboardService {
  private readonly snapshotRepo: SnapshotRepository;
  private readonly financeService: FinanceService;
  private readonly investmentService: InvestmentService;
  private readonly dividendService: DividendService;
  private readonly cashTxRepo: CashTransactionRepository;
  private readonly expenseRepo: ExpenseRepository;
  private readonly incomeRepo: IncomeRepository;
  private readonly categoryRepo: CategoryRepository;
  private readonly creditCardRepo: CreditCardRepository;
  private readonly invTxRepo: InvestmentTransactionRepository;
  private readonly assetPriceRepo: AssetPriceRepository;
  private readonly fixedIncomeRepo: FixedIncomeRepository;
  private readonly fixedIncomeService: FixedIncomeService;

  constructor(db: DbClient = prisma) {
    this.snapshotRepo = new SnapshotRepository(db);
    this.financeService = new FinanceService(db);
    this.investmentService = new InvestmentService(db);
    this.dividendService = new DividendService(db);
    this.cashTxRepo = new CashTransactionRepository(db);
    this.expenseRepo = new ExpenseRepository(db);
    this.incomeRepo = new IncomeRepository(db);
    this.categoryRepo = new CategoryRepository(db);
    this.creditCardRepo = new CreditCardRepository(db);
    this.invTxRepo = new InvestmentTransactionRepository(db);
    this.assetPriceRepo = new AssetPriceRepository(db);
    this.fixedIncomeRepo = new FixedIncomeRepository(db);
    this.fixedIncomeService = new FixedIncomeService(db);
  }

  private computeStartDate(period: DashboardPeriod, endDate: string): string {
    switch (period) {
      case '30d':
        return addDaysIso(endDate, -30);
      case '3m':
        return subtractMonthsIso(endDate, 3);
      case '6m':
        return subtractMonthsIso(endDate, 6);
      case '12m':
        return subtractMonthsIso(endDate, 12);
      case 'current_year':
        return `${endDate.slice(0, 4)}-01-01`;
      case 'all':
        return '1970-01-01';
    }
  }

  async getSummary(
    userId: string,
    referenceDate: string = new Date().toISOString().slice(0, 10),
  ): Promise<DashboardSummaryResponse> {
    const year = Number(referenceDate.slice(0, 4));
    const month = Number(referenceDate.slice(5, 7));
    const lastDayPrevMonth = new Date(Date.UTC(year, month - 1, 0)).toISOString().slice(0, 10);

    const [financeSummary, portfolio, fixedIncome, fixedIncomePrevMonth, dividendsUpcoming] =
      await Promise.all([
        this.financeService.getSummary(userId, year, month, referenceDate),
        this.investmentService.getPortfolio(userId),
        this.fixedIncomeService.list(userId, referenceDate),
        this.fixedIncomeService.list(userId, lastDayPrevMonth),
        this.dividendService.getUpcoming(userId, referenceDate, year),
      ]);

    const fixedIncomeMonthYieldCents =
      fixedIncome.summary.total_current_value_cents -
      fixedIncomePrevMonth.summary.total_current_value_cents;

    const cashBalanceCents = financeSummary.available_cash.available_cash_cents;
    const investmentValueCents =
      portfolio.summary.total_market_value_cents + fixedIncome.summary.total_current_value_cents;
    const totalInvestedCents =
      portfolio.summary.total_cost_basis_cents + fixedIncome.summary.total_principal_cents;
    const totalUnrealizedPnlCents =
      portfolio.summary.total_unrealized_pnl_cents + fixedIncomeMonthYieldCents;

    const consolidated = consolidateTotalPatrimony(cashBalanceCents, investmentValueCents);

    // Persiste/atualiza o snapshot do dia de referência
    await this.snapshotRepo.upsert(userId, {
      reference_date: referenceDate,
      cash_balance_cents: consolidated.cash_balance_cents,
      investment_value_cents: consolidated.investment_value_cents,
      total_patrimony_cents: consolidated.total_patrimony_cents,
      total_invested_cents: totalInvestedCents,
      unrealized_pnl_cents: totalUnrealizedPnlCents,
    });

    // Alocação patrimonial: Caixa + Classes de Ativos + Renda Fixa
    const allocationMap = new Map<string, number>();
    if (consolidated.cash_balance_cents > 0) {
      allocationMap.set('cash', consolidated.cash_balance_cents);
    }
    if (fixedIncome.summary.total_current_value_cents > 0) {
      allocationMap.set('fixed_income', fixedIncome.summary.total_current_value_cents);
    }

    for (const pos of portfolio.positions) {
      if (pos.market_value_cents <= 0) continue;
      const type = pos.asset.asset_type;
      allocationMap.set(type, (allocationMap.get(type) ?? 0) + pos.market_value_cents);
    }

    const totalPositiveBase = Array.from(allocationMap.values()).reduce((acc, v) => acc + v, 0);
    const totalBaseDec = new Decimal(totalPositiveBase);

    const allocation: DashboardAllocationItem[] = Array.from(allocationMap.entries())
      .map(([category, valueCents]) => {
        const percentage = totalBaseDec.gt(0)
          ? new Decimal(valueCents)
              .dividedBy(totalBaseDec)
              .times(100)
              .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
              .toNumber()
          : 0;

        return {
          category: category as DashboardAllocationItem['category'],
          label:
            category === 'cash' ? 'Caixa Disponível' : (ASSET_TYPE_LABELS[category] ?? 'Outros'),
          value_cents: valueCents,
          percentage,
        };
      })
      .sort((a, b) => b.value_cents - a.value_cents);

    const topAssets: DashboardTopAssetItem[] = portfolio.positions.slice(0, 5).map((pos) => ({
      asset_id: pos.asset.id,
      ticker: pos.asset.ticker,
      name: pos.asset.name,
      asset_type: pos.asset.asset_type,
      quantity: pos.quantity,
      current_price_cents: pos.current_price_cents,
      market_value_cents: pos.market_value_cents,
      unrealized_pnl_cents: pos.unrealized_pnl_cents,
      unrealized_pnl_percent: pos.unrealized_pnl_percent,
      allocation_percent: pos.allocation_percent,
    }));

    const totalUnrealizedPercent =
      totalInvestedCents > 0
        ? new Decimal(totalUnrealizedPnlCents)
            .dividedBy(totalInvestedCents)
            .times(100)
            .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
            .toNumber()
        : 0;

    return {
      reference_date: referenceDate,
      patrimony: {
        total_patrimony_cents: consolidated.total_patrimony_cents,
        cash_balance_cents: consolidated.cash_balance_cents,
        investment_value_cents: consolidated.investment_value_cents,
        total_invested_cents: totalInvestedCents,
        unrealized_pnl_cents: totalUnrealizedPnlCents,
        unrealized_pnl_percent: totalUnrealizedPercent,
        realized_pnl_cents: portfolio.summary.total_realized_pnl_cents,
        total_pnl_cents: totalUnrealizedPnlCents + portfolio.summary.total_realized_pnl_cents,
      },
      monthly_operational: {
        year: financeSummary.monthly_summary.period.year,
        month: financeSummary.monthly_summary.period.month,
        total_incomes_cents: financeSummary.monthly_summary.total_incomes_cents,
        total_expenses_paid_cents: financeSummary.monthly_summary.total_expenses_paid_cents,
        total_expenses_pending_cents: financeSummary.monthly_summary.total_expenses_pending_cents,
        monthly_balance_cents: financeSummary.monthly_summary.monthly_balance_cents,
        open_invoices_total_cents: financeSummary.open_invoices_total_cents,
        open_invoices_breakdown: financeSummary.open_invoices_breakdown,
        monthly_account_expenses_cents: financeSummary.monthly_account_expenses_cents,
        monthly_card_expenses_cents: financeSummary.monthly_card_expenses_cents,
      },
      dividends: {
        received_month_cents: dividendsUpcoming.metrics.total_received_month_cents,
        received_year_cents: dividendsUpcoming.metrics.total_received_year_cents,
        projected_30_days_cents: dividendsUpcoming.metrics.projected_30_days_cents,
        total_projected_cents: dividendsUpcoming.metrics.total_projected_cents,
      },
      allocation,
      top_assets: topAssets,
      portfolio_assets_count: portfolio.summary.assets_count,
    };
  }

  async getEvolution(
    userId: string,
    period: DashboardPeriod = '6m',
    referenceDate: string = new Date().toISOString().slice(0, 10),
  ): Promise<DashboardEvolutionResponse> {
    const rawStartDate = this.computeStartDate(period, referenceDate);

    const [
      vrCardIds,
      allUserIncomes,
      allUserExpenses,
      allRawCashTx,
      allInvTx,
      allRawFixedIncome,
      cdiRate,
    ] = await Promise.all([
      this.creditCardRepo.findVrCardIds(userId),
      this.incomeRepo.findAll(userId),
      this.expenseRepo.findAll(userId),
      this.cashTxRepo.findByPeriod(userId, undefined, referenceDate),
      this.invTxRepo.findAll(userId, { endDate: referenceDate }),
      this.fixedIncomeRepo.findAll(userId),
      this.fixedIncomeService.getCdiAnnualRate(userId),
    ]);

    const vrIncomeIds = new Set(
      allUserIncomes
        .filter((inc) => Boolean(inc.credit_card_id && vrCardIds.has(inc.credit_card_id)))
        .map((inc) => inc.id),
    );
    const allIncomes = allUserIncomes.filter(
      (inc) => inc.received_date <= referenceDate && !vrIncomeIds.has(inc.id),
    );
    const allPaidExpenses = allUserExpenses.filter(
      (exp) =>
        exp.payment_status === 'paid' &&
        exp.expense_date <= referenceDate &&
        !(exp.credit_card_id && vrCardIds.has(exp.credit_card_id)),
    );
    const allCashTx = allRawCashTx.filter(
      (t) => !(t.reference_type === 'income' && t.reference_id && vrIncomeIds.has(t.reference_id)),
    );
    const deposits = allCashTx.filter((t) => t.transaction_type === 'investment_deposit');
    const withdrawals = allCashTx.filter((t) => t.transaction_type === 'investment_withdrawal');
    const allFixedIncome = allRawFixedIncome.filter((fi) => fi.application_date <= referenceDate);

    // Busca todas as cotações até referenceDate agrupadas por ativo
    const assetIds = Array.from(new Set(allInvTx.map((t) => t.asset_id)));
    const pricesByAsset = new Map<string, Array<{ reference_date: string; price_cents: number }>>();
    const priceHistories = await Promise.all(
      assetIds.map((assetId) => this.assetPriceRepo.findHistoryByAssetId(userId, assetId)),
    );
    assetIds.forEach((assetId, index) => {
      const history = (priceHistories[index] ?? [])
        .filter((p) => p.reference_date <= referenceDate)
        .map((p) => ({ reference_date: p.reference_date, price_cents: p.price_cents }))
        .sort((a, b) => a.reference_date.localeCompare(b.reference_date));
      pricesByAsset.set(assetId, history);
    });

    const allEventDates = new Set<string>();
    for (const inc of allIncomes) allEventDates.add(inc.received_date);
    for (const exp of allPaidExpenses) allEventDates.add(exp.expense_date);
    for (const tx of allCashTx) allEventDates.add(tx.transaction_date);
    for (const inv of allInvTx) allEventDates.add(inv.transaction_date);
    for (const fi of allFixedIncome) allEventDates.add(fi.application_date);
    for (const prices of pricesByAsset.values()) {
      for (const p of prices) allEventDates.add(p.reference_date);
    }

    const sortedAllDates = Array.from(allEventDates).sort((a, b) => a.localeCompare(b));
    const firstEventDate = sortedAllDates[0];
    const effectiveStartDate =
      period === 'all' ? (firstEventDate ?? referenceDate) : rawStartDate;

    const pointDatesSet = new Set<string>(
      sortedAllDates.filter((d) => d >= effectiveStartDate && d <= referenceDate),
    );
    if (period !== 'all' && firstEventDate && firstEventDate < effectiveStartDate) {
      pointDatesSet.add(effectiveStartDate);
    }
    pointDatesSet.add(referenceDate);

    const pointDates = Array.from(pointDatesSet).sort((a, b) => a.localeCompare(b));

    const chronologicalCashTx = [...allCashTx].sort((a, b) =>
      a.transaction_date.localeCompare(b.transaction_date),
    );

    const points: DashboardEvolutionPoint[] = pointDates.map((date) => {
      const cashResult = calculateAvailableCash(
        allIncomes.filter((inc) => inc.received_date <= date),
        allPaidExpenses.filter((exp) => exp.expense_date <= date),
        deposits.filter((tx) => tx.transaction_date <= date),
        withdrawals.filter((tx) => tx.transaction_date <= date),
      );

      let investmentValueCents = 0;
      let totalInvestedCents = 0;

      for (const assetId of assetIds) {
        const assetTx: Array<Parameters<typeof calculatePositionAndAveragePrice>[0][number]> =
          allInvTx
            .filter((t) => t.asset_id === assetId && t.transaction_date <= date)
            .map((t) => ({
              id: t.id,
              transaction_type: t.transaction_type,
              quantity: t.quantity,
              unit_price_cents: t.unit_price_cents,
              fees_cents: t.fees_cents,
              transaction_date: t.transaction_date,
              created_at: t.created_at,
            }));

        if (assetTx.length === 0) continue;

        const pos = calculatePositionAndAveragePrice(assetTx);
        if (pos.quantity <= 0) continue;

        totalInvestedCents += pos.total_cost_cents;

        const prices = pricesByAsset.get(assetId) ?? [];
        let latestPriceCents: number | null = null;
        for (const p of prices) {
          if (p.reference_date <= date) {
            latestPriceCents = p.price_cents;
          } else {
            break;
          }
        }

        if (latestPriceCents !== null) {
          investmentValueCents += Math.round(pos.quantity * latestPriceCents);
        } else {
          investmentValueCents += pos.total_cost_cents;
        }
      }

      for (const fi of allFixedIncome) {
        if (fi.application_date > date) continue;
        const val = calculateFixedIncomeValuation(
          {
            principal_cents: fi.principal_cents,
            indexer: fi.indexer,
            rate_value: fi.rate_value,
            application_date: fi.application_date,
            maturity_date: fi.maturity_date,
          },
          cdiRate,
          date,
        );
        totalInvestedCents += fi.principal_cents;
        investmentValueCents += val.current_value_cents;
      }

      const cashBalanceCents = cashResult.available_cash_cents;
      const totalPatrimonyCents = cashBalanceCents + investmentValueCents;
      const unrealizedPnlCents = investmentValueCents - totalInvestedCents;

      const txUpToDate = chronologicalCashTx.filter((t) => t.transaction_date <= date);
      const cumulativeContributions = calculateNetExternalContributions(txUpToDate);

      return {
        reference_date: date,
        label: formatShortDateLabel(date),
        cash_balance_cents: cashBalanceCents,
        investment_value_cents: investmentValueCents,
        total_patrimony_cents: totalPatrimonyCents,
        total_invested_cents: totalInvestedCents,
        unrealized_pnl_cents: unrealizedPnlCents,
        cumulative_contributions_cents: cumulativeContributions,
      };
    });

    const firstPoint = points[0];
    const lastPoint = points[points.length - 1];
    const initialPatrimony = firstPoint ? firstPoint.total_patrimony_cents : 0;
    const finalPatrimony = lastPoint ? lastPoint.total_patrimony_cents : 0;

    const periodStartForContrib = firstPoint ? firstPoint.reference_date : effectiveStartDate;
    const txInPeriod = chronologicalCashTx.filter(
      (t) => t.transaction_date > periodStartForContrib && t.transaction_date <= referenceDate,
    );
    const netContributionsInPeriod = calculateNetExternalContributions(txInPeriod);

    const periodGrowth = calculatePatrimonyGrowthDecomposition({
      initial_patrimony_cents: initialPatrimony,
      final_patrimony_cents: finalPatrimony,
      net_contributions_cents: netContributionsInPeriod,
    });

    return {
      period,
      start_date: effectiveStartDate,
      end_date: referenceDate,
      points,
      period_growth: periodGrowth,
    };
  }

  async getUpcomingEvents(
    userId: string,
    referenceDate: string = new Date().toISOString().slice(0, 10),
    days: number = 30,
  ): Promise<DashboardEventsResponse> {
    const windowEndDate = addDaysIso(referenceDate, days);

    const [upcomingDividendsResp, categories, pendingExpenses] = await Promise.all([
      this.dividendService.getUpcoming(userId, referenceDate),
      this.categoryRepo.findAll(userId),
      this.expenseRepo.findByPeriod(userId, undefined, undefined, undefined, 'pending'),
    ]);

    const upcomingDividends: UpcomingDividendEvent[] = upcomingDividendsResp.dividends
      .filter((d) => d.payment_date >= referenceDate && d.payment_date <= windowEndDate)
      .map((d) => ({
        id: d.id,
        kind: 'dividend',
        ticker: d.ticker,
        asset_name: d.asset_name,
        event_type: d.event_type,
        amount_cents: d.total_amount_cents,
        due_date: d.payment_date,
        days_remaining: diffDaysIso(referenceDate, d.payment_date),
        payment_status: d.payment_status,
      }));

    const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

    const upcomingExpenses: UpcomingExpenseEvent[] = pendingExpenses
      .filter((exp) => {
        const dueDate = exp.due_date ?? exp.expense_date;
        return dueDate >= referenceDate && dueDate <= windowEndDate;
      })
      .map((exp) => {
        const dueDate = exp.due_date ?? exp.expense_date;
        return {
          id: exp.id,
          kind: 'expense',
          description: exp.description,
          category_name: categoryMap.get(exp.category_id) ?? 'Despesa',
          amount_cents: exp.amount_cents,
          due_date: dueDate,
          days_remaining: diffDaysIso(referenceDate, dueDate),
          payment_status: exp.payment_status,
        };
      });

    const events: DashboardUpcomingEvent[] = [...upcomingDividends, ...upcomingExpenses].sort(
      (a, b) => a.due_date.localeCompare(b.due_date),
    );

    return {
      reference_date: referenceDate,
      window_end_date: windowEndDate,
      upcoming_dividends: upcomingDividends,
      upcoming_expenses: upcomingExpenses,
      events,
    };
  }
}
