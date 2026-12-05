import type { DatabaseSync } from 'node:sqlite';
import { Decimal } from 'decimal.js';
import {
  calculateNetExternalContributions,
  calculatePatrimonyGrowthDecomposition,
  consolidateTotalPatrimony,
} from '../../../core/financial-engine/patrimony.js';
import { getDatabase } from '../../../database/connection.js';
import { DividendService } from '../../dividends/services/dividend.service.js';
import { CashTransactionRepository } from '../../finance/repositories/cash-transaction.repository.js';
import { CategoryRepository } from '../../finance/repositories/category.repository.js';
import { ExpenseRepository } from '../../finance/repositories/expense.repository.js';
import { FinanceService } from '../../finance/services/finance.service.js';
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
  private readonly categoryRepo: CategoryRepository;

  constructor(db: DatabaseSync = getDatabase()) {
    this.snapshotRepo = new SnapshotRepository(db);
    this.financeService = new FinanceService(db);
    this.investmentService = new InvestmentService(db);
    this.dividendService = new DividendService(db);
    this.cashTxRepo = new CashTransactionRepository(db);
    this.expenseRepo = new ExpenseRepository(db);
    this.categoryRepo = new CategoryRepository(db);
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

  getSummary(referenceDate: string = new Date().toISOString().slice(0, 10)): DashboardSummaryResponse {
    const year = Number(referenceDate.slice(0, 4));
    const month = Number(referenceDate.slice(5, 7));

    const financeSummary = this.financeService.getSummary(year, month);
    const portfolio = this.investmentService.getPortfolio();
    const dividendsUpcoming = this.dividendService.getUpcoming(referenceDate, year);

    const cashBalanceCents = financeSummary.available_cash.available_cash_cents;
    const investmentValueCents = portfolio.summary.total_market_value_cents;

    const consolidated = consolidateTotalPatrimony(cashBalanceCents, investmentValueCents);

    // Persiste/atualiza o snapshot do dia de referência
    this.snapshotRepo.upsert({
      reference_date: referenceDate,
      cash_balance_cents: consolidated.cash_balance_cents,
      investment_value_cents: consolidated.investment_value_cents,
      total_patrimony_cents: consolidated.total_patrimony_cents,
      total_invested_cents: portfolio.summary.total_cost_basis_cents,
      unrealized_pnl_cents: portfolio.summary.total_unrealized_pnl_cents,
    });

    // Alocação patrimonial: Caixa + Classes de Ativos
    const allocationMap = new Map<string, number>();
    if (consolidated.cash_balance_cents > 0) {
      allocationMap.set('cash', consolidated.cash_balance_cents);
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
          label: category === 'cash' ? 'Caixa Disponível' : (ASSET_TYPE_LABELS[category] ?? 'Outros'),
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

    return {
      reference_date: referenceDate,
      patrimony: {
        total_patrimony_cents: consolidated.total_patrimony_cents,
        cash_balance_cents: consolidated.cash_balance_cents,
        investment_value_cents: consolidated.investment_value_cents,
        total_invested_cents: portfolio.summary.total_cost_basis_cents,
        unrealized_pnl_cents: portfolio.summary.total_unrealized_pnl_cents,
        unrealized_pnl_percent: portfolio.summary.total_unrealized_pnl_percent,
        realized_pnl_cents: portfolio.summary.total_realized_pnl_cents,
        total_pnl_cents: portfolio.summary.total_pnl_cents,
      },
      monthly_operational: {
        year: financeSummary.monthly_summary.period.year,
        month: financeSummary.monthly_summary.period.month,
        total_incomes_cents: financeSummary.monthly_summary.total_incomes_cents,
        total_expenses_paid_cents: financeSummary.monthly_summary.total_expenses_paid_cents,
        total_expenses_pending_cents: financeSummary.monthly_summary.total_expenses_pending_cents,
        monthly_balance_cents: financeSummary.monthly_summary.monthly_balance_cents,
        open_invoices_total_cents: financeSummary.open_invoices_total_cents,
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

  getEvolution(
    period: DashboardPeriod = '6m',
    referenceDate: string = new Date().toISOString().slice(0, 10),
  ): DashboardEvolutionResponse {
    // Garante snapshot atualizado na data de referência
    this.getSummary(referenceDate);

    const rawStartDate = this.computeStartDate(period, referenceDate);
    const snapshots = this.snapshotRepo.findByPeriod(
      period === 'all' ? undefined : rawStartDate,
      referenceDate,
    );

    const allCashTx = this.cashTxRepo.findByPeriod(undefined, referenceDate);
    const chronologicalTx = [...allCashTx].sort((a, b) =>
      a.transaction_date.localeCompare(b.transaction_date),
    );

    const firstSnapshot = snapshots[0];
    const effectiveStartDate =
      period === 'all' && firstSnapshot ? firstSnapshot.reference_date : rawStartDate;

    const points: DashboardEvolutionPoint[] = snapshots.map((snap) => {
      const txUpToDate = chronologicalTx.filter((t) => t.transaction_date <= snap.reference_date);
      const cumulativeContributions = calculateNetExternalContributions(txUpToDate);

      return {
        reference_date: snap.reference_date,
        label: formatShortDateLabel(snap.reference_date),
        cash_balance_cents: snap.cash_balance_cents,
        investment_value_cents: snap.investment_value_cents,
        total_patrimony_cents: snap.total_patrimony_cents,
        total_invested_cents: snap.total_invested_cents,
        unrealized_pnl_cents: snap.unrealized_pnl_cents,
        cumulative_contributions_cents: cumulativeContributions,
      };
    });

    const firstPoint = points[0];
    const lastPoint = points[points.length - 1];
    const initialPatrimony = firstPoint ? firstPoint.total_patrimony_cents : 0;
    const finalPatrimony = lastPoint ? lastPoint.total_patrimony_cents : 0;

    const periodStartForContrib = firstPoint ? firstPoint.reference_date : effectiveStartDate;
    const txInPeriod = chronologicalTx.filter(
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

  getUpcomingEvents(
    referenceDate: string = new Date().toISOString().slice(0, 10),
    days: number = 30,
  ): DashboardEventsResponse {
    const windowEndDate = addDaysIso(referenceDate, days);

    const upcomingDividendsRaw = this.dividendService.getUpcoming(referenceDate).dividends;
    const upcomingDividends: UpcomingDividendEvent[] = upcomingDividendsRaw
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

    const categories = this.categoryRepo.findAll();
    const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

    const pendingExpenses = this.expenseRepo.findByPeriod(undefined, undefined, undefined, 'pending');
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

    const events: DashboardUpcomingEvent[] = [...upcomingDividends, ...upcomingExpenses].sort((a, b) =>
      a.due_date.localeCompare(b.due_date),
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
