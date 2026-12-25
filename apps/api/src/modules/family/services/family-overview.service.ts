import { Prisma } from '@prisma/client';
import { Decimal } from 'decimal.js';
import { AppError } from '../../../core/errors/app-error.js';
import { aggregatePassiveIncome } from '../../../core/financial-engine/dividends.js';
import {
  calculatePatrimonyGrowthDecomposition,
  consolidateTotalPatrimony,
} from '../../../core/financial-engine/patrimony.js';
import { prisma, type DbClient } from '../../../database/prisma.js';
import { CreditCardRepository } from '../../credit-cards/repositories/credit-card.repository.js';
import { CreditCardService } from '../../credit-cards/services/credit-card.service.js';
import type { CreditCardAnalyticsFilter } from '../../credit-cards/types/index.js';
import { DashboardService } from '../../dashboard/services/dashboard.service.js';
import type {
  DashboardAllocationItem,
  DashboardEvolutionPoint,
  DashboardPeriod,
  DashboardTopAssetItem,
} from '../../dashboard/types/index.js';
import { DividendService } from '../../dividends/services/dividend.service.js';
import { CategoryRepository } from '../../finance/repositories/category.repository.js';
import {
  FinanceService,
  type ExpenseAnalyticsMonthlyPoint,
  type MonthlyChartPoint,
} from '../../finance/services/finance.service.js';
import { RecurrenceMaterializer } from '../../finance/services/recurrence-materializer.js';
import { FixedIncomeService } from '../../investments/services/fixed-income.service.js';
import { InvestmentService } from '../../investments/services/investment.service.js';
import { FamilyRepository } from '../repositories/family.repository.js';
import type {
  FamilyConsolidatedTickerPosition,
  FamilyCreditCardAlert,
  FamilyCreditCardAnalyticsResponse,
  FamilyCreditCardInvoiceDetails,
  FamilyCreditCardListResponse,
  FamilyCreditCardWithSummary,
  FamilyDashboardEventsResponse,
  FamilyDashboardEvolutionResponse,
  FamilyDashboardSummaryResponse,
  FamilyDashboardUpcomingEvent,
  FamilyDividendItem,
  FamilyDividendsResponse,
  FamilyExpenseItem,
  FamilyFinanceAnalyticsResponse,
  FamilyFinanceSummaryResponse,
  FamilyFixedIncomeItem,
  FamilyFixedIncomeResponse,
  FamilyIncomeItem,
  FamilyMemberBasicDTO,
  FamilyMemberDTO,
  FamilyMemberFinanceBreakdown,
  FamilyMemberPatrimonyBreakdown,
  FamilyMemberSpendingPoint,
  FamilyOpenInvoiceCardBreakdown,
  FamilyPortfolioItemByMember,
  FamilyPortfolioResponse,
  FamilyUpcomingDividendEvent,
  FamilyUpcomingExpenseEvent,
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

function formatShortDateLabel(isoDate: string): string {
  const [, month, day] = isoDate.split('-');
  return `${day}/${month}`;
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days));
  return dt.toISOString().slice(0, 10);
}

function toMemberBasic(member: FamilyMemberDTO): FamilyMemberBasicDTO {
  return {
    id: member.user_id,
    name: member.name,
    username: member.username,
    role: member.role,
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export class FamilyOverviewService {
  private readonly familyRepo: FamilyRepository;
  private readonly financeService: FinanceService;
  private readonly creditCardService: CreditCardService;
  private readonly dashboardService: DashboardService;
  private readonly investmentService: InvestmentService;
  private readonly fixedIncomeService: FixedIncomeService;
  private readonly dividendService: DividendService;
  private readonly categoryRepo: CategoryRepository;
  private readonly creditCardRepo: CreditCardRepository;
  private readonly recurrenceMaterializer: RecurrenceMaterializer;

  constructor(private readonly db: DbClient = prisma) {
    this.familyRepo = new FamilyRepository();
    this.financeService = new FinanceService(db);
    this.creditCardService = new CreditCardService(db);
    this.dashboardService = new DashboardService(db);
    this.investmentService = new InvestmentService(db);
    this.fixedIncomeService = new FixedIncomeService(db);
    this.dividendService = new DividendService(db);
    this.categoryRepo = new CategoryRepository(db);
    this.creditCardRepo = new CreditCardRepository(db);
    this.recurrenceMaterializer = new RecurrenceMaterializer(db);
  }

  protected async resolveTargetMembers(
    familyId: string,
    requestedMemberId?: string,
  ): Promise<FamilyMemberDTO[]> {
    const allMembers = await this.familyRepo.listMembersByFamilyId(familyId, this.db);
    if (!requestedMemberId) {
      return allMembers;
    }

    const found = allMembers.find((member) => member.user_id === requestedMemberId);
    if (!found) {
      throw AppError.notFound('Membro não encontrado nesta família.', 'FAMILY_MEMBER_NOT_FOUND');
    }

    return [found];
  }

  private async resolveFamilyCardOwner(
    familyId: string,
    cardId: string,
  ): Promise<{ owner: FamilyMemberDTO }> {
    const allMembers = await this.familyRepo.listMembersByFamilyId(familyId, this.db);
    const memberMap = new Map(allMembers.map((m) => [m.user_id, m]));
    const memberIds = allMembers.map((m) => m.user_id);

    if (memberIds.length === 0) {
      throw AppError.notFound('Cartão de crédito não encontrado', 'CREDIT_CARD_NOT_FOUND');
    }

    const card = await this.db.creditCard.findFirst({
      where: {
        id: cardId,
        user_id: { in: memberIds },
      },
      select: { id: true, user_id: true },
    });

    if (!card || !card.user_id) {
      throw AppError.notFound('Cartão de crédito não encontrado', 'CREDIT_CARD_NOT_FOUND');
    }

    const owner = memberMap.get(card.user_id);
    if (!owner) {
      throw AppError.notFound('Cartão de crédito não encontrado', 'CREDIT_CARD_NOT_FOUND');
    }

    return { owner };
  }

  // --- Finance ---

  async getFinanceSummary(
    familyId: string,
    options: {
      year?: number;
      month?: number;
      memberId?: string;
      referenceDate?: string;
    } = {},
  ): Promise<FamilyFinanceSummaryResponse> {
    const targetMembers = await this.resolveTargetMembers(familyId, options.memberId);
    const now = new Date();
    const referenceDate = options.referenceDate ?? now.toISOString().slice(0, 10);
    const targetYear = options.year ?? Number(referenceDate.slice(0, 4));
    const targetMonth = options.month ?? Number(referenceDate.slice(5, 7));

    const summaries = await Promise.all(
      targetMembers.map(async (member) => ({
        member,
        summary: await this.financeService.getSummary(
          member.user_id,
          targetYear,
          targetMonth,
          referenceDate,
        ),
      })),
    );

    const availableCash = {
      total_incomes_cents: 0,
      total_expenses_paid_cents: 0,
      total_deposits_cents: 0,
      total_withdrawals_cents: 0,
      available_cash_cents: 0,
    };

    const monthlySummary = {
      period: { year: targetYear, month: targetMonth },
      total_incomes_cents: 0,
      total_expenses_paid_cents: 0,
      total_expenses_pending_cents: 0,
      monthly_balance_cents: 0,
    };

    let openInvoicesTotalCents = 0;
    let monthlyAccountExpensesCents = 0;
    let monthlyCardExpensesCents = 0;
    const openInvoicesBreakdown: FamilyOpenInvoiceCardBreakdown[] = [];
    const last6MonthsMap = new Map<string, MonthlyChartPoint>();
    const spendingByMember: FamilyMemberFinanceBreakdown[] = [];

    for (const { member, summary } of summaries) {
      const basic = toMemberBasic(member);

      availableCash.total_incomes_cents += summary.available_cash.total_incomes_cents;
      availableCash.total_expenses_paid_cents += summary.available_cash.total_expenses_paid_cents;
      availableCash.total_deposits_cents += summary.available_cash.total_deposits_cents;
      availableCash.total_withdrawals_cents += summary.available_cash.total_withdrawals_cents;
      availableCash.available_cash_cents += summary.available_cash.available_cash_cents;

      monthlySummary.total_incomes_cents += summary.monthly_summary.total_incomes_cents;
      monthlySummary.total_expenses_paid_cents += summary.monthly_summary.total_expenses_paid_cents;
      monthlySummary.total_expenses_pending_cents +=
        summary.monthly_summary.total_expenses_pending_cents;
      monthlySummary.monthly_balance_cents += summary.monthly_summary.monthly_balance_cents;

      openInvoicesTotalCents += summary.open_invoices_total_cents;
      monthlyAccountExpensesCents += summary.monthly_account_expenses_cents;
      monthlyCardExpensesCents += summary.monthly_card_expenses_cents;

      for (const cardBreakdown of summary.open_invoices_breakdown) {
        openInvoicesBreakdown.push({
          ...cardBreakdown,
          member: basic,
        });
      }

      for (const point of summary.last_6_months) {
        const existing = last6MonthsMap.get(point.month);
        if (existing) {
          existing.total_incomes_cents += point.total_incomes_cents;
          existing.total_expenses_paid_cents += point.total_expenses_paid_cents;
        } else {
          last6MonthsMap.set(point.month, { ...point });
        }
      }

      spendingByMember.push({
        member: basic,
        total_incomes_cents: summary.monthly_summary.total_incomes_cents,
        total_expenses_paid_cents: summary.monthly_summary.total_expenses_paid_cents,
        total_expenses_pending_cents: summary.monthly_summary.total_expenses_pending_cents,
        account_expenses_cents: summary.monthly_account_expenses_cents,
        card_expenses_cents: summary.monthly_card_expenses_cents,
        total_expenses_cents:
          summary.monthly_account_expenses_cents + summary.monthly_card_expenses_cents,
        available_cash_cents: summary.available_cash.available_cash_cents,
        open_invoices_total_cents: summary.open_invoices_total_cents,
      });
    }

    const last6Months = Array.from(last6MonthsMap.values()).sort((a, b) =>
      a.month.localeCompare(b.month),
    );
    spendingByMember.sort((a, b) => b.total_expenses_cents - a.total_expenses_cents);

    return {
      available_cash: availableCash,
      monthly_summary: monthlySummary,
      last_6_months: last6Months,
      open_invoices_total_cents: openInvoicesTotalCents,
      open_invoices_breakdown: openInvoicesBreakdown,
      monthly_account_expenses_cents: monthlyAccountExpensesCents,
      monthly_card_expenses_cents: monthlyCardExpensesCents,
      spending_by_member: spendingByMember,
    };
  }

  async listExpenses(
    familyId: string,
    filters: {
      startDate?: string;
      endDate?: string;
      memberId?: string;
      paymentStatus?: 'paid' | 'pending';
      categoryName?: string;
    } = {},
  ): Promise<FamilyExpenseItem[]> {
    const targetMembers = await this.resolveTargetMembers(familyId, filters.memberId);

    const perMember = await Promise.all(
      targetMembers.map(async (member) => {
        const [expenses, categories, cards] = await Promise.all([
          this.financeService.listExpenses(member.user_id, {
            startDate: filters.startDate,
            endDate: filters.endDate,
            paymentStatus: filters.paymentStatus,
          }),
          this.categoryRepo.findAll(member.user_id),
          this.creditCardRepo.findAll(member.user_id),
        ]);

        const categoryMap = new Map(categories.map((c) => [c.id, c]));
        const cardMap = new Map(cards.map((c) => [c.id, c]));
        const basic = toMemberBasic(member);

        return expenses.map<FamilyExpenseItem>((exp) => {
          const cat = categoryMap.get(exp.category_id);
          const card = exp.credit_card_id ? cardMap.get(exp.credit_card_id) : undefined;
          return {
            ...exp,
            member: basic,
            category_name: cat?.name ?? 'Sem categoria',
            category_color: cat?.color ?? null,
            credit_card_name: card?.name ?? null,
            credit_card_last_four: card?.last_four ?? null,
            credit_card_brand: card?.brand ?? null,
          };
        });
      }),
    );

    let items = perMember.flat();

    if (filters.categoryName) {
      const normalizedTarget = filters.categoryName.trim().toLowerCase();
      items = items.filter((item) => item.category_name.trim().toLowerCase() === normalizedTarget);
    }

    items.sort((a, b) => {
      const dateCmp = b.expense_date.localeCompare(a.expense_date);
      if (dateCmp !== 0) return dateCmp;
      return b.created_at.localeCompare(a.created_at);
    });

    return items;
  }

  async listIncomes(
    familyId: string,
    filters: {
      startDate?: string;
      endDate?: string;
      memberId?: string;
    } = {},
  ): Promise<FamilyIncomeItem[]> {
    const targetMembers = await this.resolveTargetMembers(familyId, filters.memberId);

    const perMember = await Promise.all(
      targetMembers.map(async (member) => {
        const [incomes, categories, cards] = await Promise.all([
          this.financeService.listIncomes(member.user_id, {
            startDate: filters.startDate,
            endDate: filters.endDate,
          }),
          this.categoryRepo.findAll(member.user_id),
          this.creditCardRepo.findAll(member.user_id),
        ]);

        const categoryMap = new Map(categories.map((c) => [c.id, c]));
        const cardMap = new Map(cards.map((c) => [c.id, c]));
        const basic = toMemberBasic(member);

        return incomes.map<FamilyIncomeItem>((inc) => {
          const cat = categoryMap.get(inc.category_id);
          const card = inc.credit_card_id ? cardMap.get(inc.credit_card_id) : undefined;
          return {
            ...inc,
            member: basic,
            category_name: cat?.name ?? 'Sem categoria',
            category_color: cat?.color ?? null,
            credit_card_name: card?.name ?? null,
          };
        });
      }),
    );

    const items = perMember.flat();
    items.sort((a, b) => {
      const dateCmp = b.received_date.localeCompare(a.received_date);
      if (dateCmp !== 0) return dateCmp;
      return b.created_at.localeCompare(a.created_at);
    });

    return items;
  }

  async getFinanceAnalytics(
    familyId: string,
    filter: {
      mode: 'month' | 'year';
      year: number;
      month?: number;
      memberId?: string;
    },
  ): Promise<FamilyFinanceAnalyticsResponse> {
    const targetMembers = await this.resolveTargetMembers(familyId, filter.memberId);
    const targetUserIds = targetMembers.map((m) => m.user_id);

    const { mode, year } = filter;
    const monthNum = mode === 'month' ? (filter.month ?? 1) : undefined;
    const targetMonth = monthNum ? `${year}-${pad2(monthNum)}` : null;

    await Promise.all(
      targetUserIds.map((userId) =>
        targetMonth
          ? this.financeService.ensureRecurrencesForMonth(userId, year, monthNum!)
          : this.recurrenceMaterializer.ensureForRange(userId, `${year}-01-01`, `${year}-12-31`),
      ),
    );

    const monthMap = new Map<string, ExpenseAnalyticsMonthlyPoint>();
    if (mode === 'year') {
      for (let m = 1; m <= 12; m += 1) {
        const ym = `${year}-${pad2(m)}`;
        monthMap.set(ym, { month: ym, total_cents: 0, by_category: [] });
      }
    }

    if (targetUserIds.length === 0) {
      return {
        mode,
        year,
        ...(monthNum !== undefined ? { month: monthNum } : {}),
        monthly_spending: Array.from(monthMap.values()),
        category_spending: [],
        member_spending: [],
      };
    }

    type NormalizedAnalyticsRow = {
      month: string;
      normalized_key: string;
      category_name: string;
      category_color: string | null;
      total_cents: bigint | number;
    };

    type MemberSpendingRow = {
      user_id: string;
      account_cents: bigint | number;
      card_cents: bigint | number;
      total_cents: bigint | number;
    };

    const userIdsSql = Prisma.join(targetUserIds);

    const [rows, memberRows] = await Promise.all([
      targetMonth
        ? this.db.$queryRaw<NormalizedAnalyticsRow[]>`
            SELECT
              SUBSTRING(e.expense_date, 1, 7) AS month,
              LOWER(TRIM(COALESCE(c.name, 'Sem categoria'))) AS normalized_key,
              MIN(TRIM(COALESCE(c.name, 'Sem categoria'))) AS category_name,
              MAX(c.color) AS category_color,
              COALESCE(SUM(e.amount_cents), 0) AS total_cents
            FROM "expenses" e
            LEFT JOIN "financial_categories" c ON c.id = e.category_id AND c.user_id = e.user_id
            WHERE e.user_id IN (${userIdsSql})
              AND SUBSTRING(e.expense_date, 1, 7) = ${targetMonth}
            GROUP BY
              SUBSTRING(e.expense_date, 1, 7),
              LOWER(TRIM(COALESCE(c.name, 'Sem categoria')))
            ORDER BY month ASC, total_cents DESC
          `
        : this.db.$queryRaw<NormalizedAnalyticsRow[]>`
            SELECT
              SUBSTRING(e.expense_date, 1, 7) AS month,
              LOWER(TRIM(COALESCE(c.name, 'Sem categoria'))) AS normalized_key,
              MIN(TRIM(COALESCE(c.name, 'Sem categoria'))) AS category_name,
              MAX(c.color) AS category_color,
              COALESCE(SUM(e.amount_cents), 0) AS total_cents
            FROM "expenses" e
            LEFT JOIN "financial_categories" c ON c.id = e.category_id AND c.user_id = e.user_id
            WHERE e.user_id IN (${userIdsSql})
              AND SUBSTRING(e.expense_date, 1, 7) LIKE ${`${year}-%`}
            GROUP BY
              SUBSTRING(e.expense_date, 1, 7),
              LOWER(TRIM(COALESCE(c.name, 'Sem categoria')))
            ORDER BY month ASC, total_cents DESC
          `,
      targetMonth
        ? this.db.$queryRaw<MemberSpendingRow[]>`
            SELECT
              e.user_id AS user_id,
              COALESCE(SUM(CASE WHEN e.credit_card_id IS NULL THEN e.amount_cents ELSE 0 END), 0) AS account_cents,
              COALESCE(SUM(CASE WHEN e.credit_card_id IS NOT NULL THEN e.amount_cents ELSE 0 END), 0) AS card_cents,
              COALESCE(SUM(e.amount_cents), 0) AS total_cents
            FROM "expenses" e
            WHERE e.user_id IN (${userIdsSql})
              AND SUBSTRING(e.expense_date, 1, 7) = ${targetMonth}
            GROUP BY e.user_id
          `
        : this.db.$queryRaw<MemberSpendingRow[]>`
            SELECT
              e.user_id AS user_id,
              COALESCE(SUM(CASE WHEN e.credit_card_id IS NULL THEN e.amount_cents ELSE 0 END), 0) AS account_cents,
              COALESCE(SUM(CASE WHEN e.credit_card_id IS NOT NULL THEN e.amount_cents ELSE 0 END), 0) AS card_cents,
              COALESCE(SUM(e.amount_cents), 0) AS total_cents
            FROM "expenses" e
            WHERE e.user_id IN (${userIdsSql})
              AND SUBSTRING(e.expense_date, 1, 7) LIKE ${`${year}-%`}
            GROUP BY e.user_id
          `,
    ]);

    const categoryTotals = new Map<
      string,
      {
        category_id: string;
        category_name: string;
        category_color: string | null;
        total_cents: number;
      }
    >();

    for (const row of rows) {
      const amount = Number(row.total_cents);
      const categoryId = `cat:${row.normalized_key}`;

      let point = monthMap.get(row.month);
      if (!point) {
        point = { month: row.month, total_cents: 0, by_category: [] };
        monthMap.set(row.month, point);
      }

      point.by_category.push({
        category_id: categoryId,
        category_name: row.category_name,
        category_color: row.category_color,
        total_cents: amount,
      });
      point.total_cents += amount;

      const existingCat = categoryTotals.get(categoryId);
      if (existingCat) {
        existingCat.total_cents += amount;
        if (!existingCat.category_color && row.category_color) {
          existingCat.category_color = row.category_color;
        }
      } else {
        categoryTotals.set(categoryId, {
          category_id: categoryId,
          category_name: row.category_name,
          category_color: row.category_color,
          total_cents: amount,
        });
      }
    }

    const monthly_spending = Array.from(monthMap.values()).sort((a, b) =>
      a.month.localeCompare(b.month),
    );

    const sortedCategories = Array.from(categoryTotals.values()).sort(
      (a, b) => b.total_cents - a.total_cents,
    );
    const totalAll = sortedCategories.reduce((acc, r) => acc + r.total_cents, 0);

    const memberRowMap = new Map(memberRows.map((row) => [row.user_id, row]));
    const member_spending: FamilyMemberSpendingPoint[] = targetMembers
      .map((member) => {
        const row = memberRowMap.get(member.user_id);
        const total = row ? Number(row.total_cents) : 0;
        const account = row ? Number(row.account_cents) : 0;
        const card = row ? Number(row.card_cents) : 0;
        return {
          member: toMemberBasic(member),
          total_cents: total,
          account_cents: account,
          card_cents: card,
          percentage: totalAll > 0 ? Math.round((total / totalAll) * 1000) / 10 : 0,
        };
      })
      .sort((a, b) => b.total_cents - a.total_cents);

    return {
      mode,
      year,
      ...(monthNum !== undefined ? { month: monthNum } : {}),
      monthly_spending,
      category_spending: sortedCategories.map((r) => ({
        category_id: r.category_id,
        category_name: r.category_name,
        category_color: r.category_color,
        total_cents: r.total_cents,
        percentage: totalAll > 0 ? Math.round((r.total_cents / totalAll) * 1000) / 10 : 0,
      })),
      member_spending,
    };
  }

  // --- Credit Cards ---

  async listCreditCards(
    familyId: string,
    options: { memberId?: string; referenceDate?: string } = {},
  ): Promise<FamilyCreditCardListResponse> {
    const targetMembers = await this.resolveTargetMembers(familyId, options.memberId);
    const referenceDate = options.referenceDate ?? new Date().toISOString().slice(0, 10);

    const perMember = await Promise.all(
      targetMembers.map(async (member) => {
        const [cardList, alerts] = await Promise.all([
          this.creditCardService.listCards(member.user_id, referenceDate),
          this.creditCardService.listAlerts(member.user_id, referenceDate),
        ]);
        const basic = toMemberBasic(member);
        return {
          cards: cardList.cards.map<FamilyCreditCardWithSummary>((card) => ({
            ...card,
            member: basic,
          })),
          open_invoices_total_cents: cardList.open_invoices_total_cents,
          alerts: alerts.map<FamilyCreditCardAlert>((alert) => ({
            ...alert,
            member: basic,
          })),
        };
      }),
    );

    const cards = perMember.flatMap((entry) => entry.cards);
    const openInvoicesTotalCents = perMember.reduce(
      (sum, entry) => sum + entry.open_invoices_total_cents,
      0,
    );
    const alerts = perMember
      .flatMap((entry) => entry.alerts)
      .sort((a, b) => a.days_until_due - b.days_until_due);

    return {
      cards,
      open_invoices_total_cents: openInvoicesTotalCents,
      alerts,
    };
  }

  async getCreditCardInvoiceDetails(
    familyId: string,
    cardId: string,
    competenceMonth: string,
    referenceDate: string = new Date().toISOString().slice(0, 10),
  ): Promise<FamilyCreditCardInvoiceDetails> {
    const { owner } = await this.resolveFamilyCardOwner(familyId, cardId);
    const [details, categories] = await Promise.all([
      this.creditCardService.getInvoiceDetails(
        owner.user_id,
        cardId,
        competenceMonth,
        referenceDate,
      ),
      this.categoryRepo.findAll(owner.user_id),
    ]);

    const categoryMap = new Map(categories.map((c) => [c.id, c]));
    const basic = toMemberBasic(owner);

    const enrichedExpenses: FamilyExpenseItem[] = details.expenses.map((exp) => {
      const cat = categoryMap.get(exp.category_id);
      return {
        ...exp,
        member: basic,
        category_name: cat?.name ?? 'Sem categoria',
        category_color: cat?.color ?? null,
        credit_card_name: details.card.name,
        credit_card_last_four: details.card.last_four,
        credit_card_brand: details.card.brand,
      };
    });

    return {
      card: details.card,
      member: basic,
      invoice: details.invoice,
      expenses: enrichedExpenses,
      used_limit_cents: details.used_limit_cents,
      available_limit_cents: details.available_limit_cents,
    };
  }

  async getCreditCardAnalytics(
    familyId: string,
    cardId: string,
    filter: CreditCardAnalyticsFilter,
  ): Promise<FamilyCreditCardAnalyticsResponse> {
    const { owner } = await this.resolveFamilyCardOwner(familyId, cardId);
    const analytics = await this.creditCardService.getAnalytics(owner.user_id, cardId, filter);
    return {
      ...analytics,
      member: toMemberBasic(owner),
    };
  }

  // --- Dashboard ---

  async getDashboardSummary(
    familyId: string,
    options: { memberId?: string; referenceDate?: string } = {},
  ): Promise<FamilyDashboardSummaryResponse> {
    const targetMembers = await this.resolveTargetMembers(familyId, options.memberId);
    const referenceDate = options.referenceDate ?? new Date().toISOString().slice(0, 10);
    const year = Number(referenceDate.slice(0, 4));
    const month = Number(referenceDate.slice(5, 7));
    const lastDayPrevMonth = new Date(Date.UTC(year, month - 1, 0)).toISOString().slice(0, 10);

    const perMember = await Promise.all(
      targetMembers.map(async (member) => {
        const [financeSummary, portfolio, fixedIncome, fixedIncomePrevMonth, dividendsUpcoming] =
          await Promise.all([
            this.financeService.getSummary(member.user_id, year, month, referenceDate),
            this.investmentService.getPortfolio(member.user_id),
            this.fixedIncomeService.list(member.user_id, referenceDate),
            this.fixedIncomeService.list(member.user_id, lastDayPrevMonth),
            this.dividendService.getUpcoming(member.user_id, referenceDate, year),
          ]);

        return {
          member,
          financeSummary,
          portfolio,
          fixedIncome,
          fixedIncomePrevMonth,
          dividendsUpcoming,
        };
      }),
    );

    let cashBalanceCents = 0;
    let investmentValueCents = 0;
    let totalInvestedCents = 0;
    let totalUnrealizedPnlCents = 0;
    let totalRealizedPnlCents = 0;

    let monthlyIncomesCents = 0;
    let monthlyExpensesPaidCents = 0;
    let monthlyExpensesPendingCents = 0;
    let monthlyBalanceCents = 0;
    let openInvoicesTotalCents = 0;
    let monthlyAccountExpensesCents = 0;
    let monthlyCardExpensesCents = 0;
    const openInvoicesBreakdown: FamilyOpenInvoiceCardBreakdown[] = [];

    let dividendsMonthCents = 0;
    let dividendsYearCents = 0;
    let dividendsProjected30Cents = 0;
    let dividendsTotalProjectedCents = 0;

    const allocationMap = new Map<string, number>();
    const rawMembersBreakdown: Array<
      Omit<FamilyMemberPatrimonyBreakdown, 'patrimony_share_percent'>
    > = [];

    // Consolidate variable-income positions by ticker for top_assets
    type TickerAgg = {
      asset_id: string;
      ticker: string;
      name: string;
      asset_type: string;
      quantity: Decimal;
      total_cost_cents: number;
      market_value_cents: number;
      unrealized_pnl_cents: number;
      current_price_cents: number | null;
      price_reference_date: string | null;
    };
    const tickerMap = new Map<string, TickerAgg>();
    let totalVariableIncomeMarketCents = 0;

    for (const entry of perMember) {
      const basic = toMemberBasic(entry.member);
      const { financeSummary, portfolio, fixedIncome, fixedIncomePrevMonth, dividendsUpcoming } =
        entry;

      const fixedIncomeMonthYieldCents =
        fixedIncome.summary.total_current_value_cents -
        fixedIncomePrevMonth.summary.total_current_value_cents;

      const memberCash = financeSummary.available_cash.available_cash_cents;
      const memberVarInc = portfolio.summary.total_market_value_cents;
      const memberFixedInc = fixedIncome.summary.total_current_value_cents;
      const memberInvestments = memberVarInc + memberFixedInc;
      const memberInvested =
        portfolio.summary.total_cost_basis_cents + fixedIncome.summary.total_principal_cents;
      const memberUnrealized =
        portfolio.summary.total_unrealized_pnl_cents + fixedIncomeMonthYieldCents;
      const memberConsolidated = consolidateTotalPatrimony(memberCash, memberInvestments);

      cashBalanceCents += memberConsolidated.cash_balance_cents;
      investmentValueCents += memberConsolidated.investment_value_cents;
      totalInvestedCents += memberInvested;
      totalUnrealizedPnlCents += memberUnrealized;
      totalRealizedPnlCents += portfolio.summary.total_realized_pnl_cents;
      totalVariableIncomeMarketCents += memberVarInc;

      monthlyIncomesCents += financeSummary.monthly_summary.total_incomes_cents;
      monthlyExpensesPaidCents += financeSummary.monthly_summary.total_expenses_paid_cents;
      monthlyExpensesPendingCents += financeSummary.monthly_summary.total_expenses_pending_cents;
      monthlyBalanceCents += financeSummary.monthly_summary.monthly_balance_cents;
      openInvoicesTotalCents += financeSummary.open_invoices_total_cents;
      monthlyAccountExpensesCents += financeSummary.monthly_account_expenses_cents;
      monthlyCardExpensesCents += financeSummary.monthly_card_expenses_cents;

      for (const invBreakdown of financeSummary.open_invoices_breakdown) {
        openInvoicesBreakdown.push({
          ...invBreakdown,
          member: basic,
        });
      }

      dividendsMonthCents += dividendsUpcoming.metrics.total_received_month_cents;
      dividendsYearCents += dividendsUpcoming.metrics.total_received_year_cents;
      dividendsProjected30Cents += dividendsUpcoming.metrics.projected_30_days_cents;
      dividendsTotalProjectedCents += dividendsUpcoming.metrics.total_projected_cents;

      if (memberFixedInc > 0) {
        allocationMap.set(
          'fixed_income',
          (allocationMap.get('fixed_income') ?? 0) + memberFixedInc,
        );
      }

      for (const pos of portfolio.positions) {
        if (pos.market_value_cents > 0) {
          const type = pos.asset.asset_type;
          allocationMap.set(type, (allocationMap.get(type) ?? 0) + pos.market_value_cents);
        }

        const tickerKey = pos.asset.ticker.toUpperCase();
        const existingTicker = tickerMap.get(tickerKey);
        if (existingTicker) {
          existingTicker.quantity = existingTicker.quantity.plus(pos.quantity);
          existingTicker.total_cost_cents += pos.total_cost_cents;
          existingTicker.market_value_cents += pos.market_value_cents;
          existingTicker.unrealized_pnl_cents += pos.unrealized_pnl_cents;
          if (
            pos.current_price_cents !== null &&
            (!existingTicker.price_reference_date ||
              (pos.price_reference_date &&
                pos.price_reference_date >= existingTicker.price_reference_date))
          ) {
            existingTicker.current_price_cents = pos.current_price_cents;
            existingTicker.price_reference_date = pos.price_reference_date;
          }
        } else {
          tickerMap.set(tickerKey, {
            asset_id: pos.asset.id,
            ticker: tickerKey,
            name: pos.asset.name,
            asset_type: pos.asset.asset_type,
            quantity: new Decimal(pos.quantity),
            total_cost_cents: pos.total_cost_cents,
            market_value_cents: pos.market_value_cents,
            unrealized_pnl_cents: pos.unrealized_pnl_cents,
            current_price_cents: pos.current_price_cents,
            price_reference_date: pos.price_reference_date,
          });
        }
      }

      rawMembersBreakdown.push({
        member: basic,
        total_patrimony_cents: memberConsolidated.total_patrimony_cents,
        cash_balance_cents: memberConsolidated.cash_balance_cents,
        variable_income_cents: memberVarInc,
        fixed_income_cents: memberFixedInc,
        investment_value_cents: memberConsolidated.investment_value_cents,
        monthly_incomes_cents: financeSummary.monthly_summary.total_incomes_cents,
        monthly_expenses_paid_cents: financeSummary.monthly_summary.total_expenses_paid_cents,
        monthly_account_expenses_cents: financeSummary.monthly_account_expenses_cents,
        monthly_card_expenses_cents: financeSummary.monthly_card_expenses_cents,
        monthly_total_expenses_cents:
          financeSummary.monthly_account_expenses_cents +
          financeSummary.monthly_card_expenses_cents,
        open_invoices_total_cents: financeSummary.open_invoices_total_cents,
        dividends_month_cents: dividendsUpcoming.metrics.total_received_month_cents,
      });
    }

    const consolidated = consolidateTotalPatrimony(cashBalanceCents, investmentValueCents);

    if (consolidated.cash_balance_cents > 0) {
      allocationMap.set('cash', consolidated.cash_balance_cents);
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

    const totalVarDec = new Decimal(totalVariableIncomeMarketCents);
    const topAssets: DashboardTopAssetItem[] = Array.from(tickerMap.values())
      .sort((a, b) => b.market_value_cents - a.market_value_cents)
      .slice(0, 5)
      .map((item) => {
        const unrealizedPct =
          item.total_cost_cents > 0
            ? new Decimal(item.unrealized_pnl_cents)
                .dividedBy(item.total_cost_cents)
                .times(100)
                .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
                .toNumber()
            : 0;
        const allocPct = totalVarDec.gt(0)
          ? new Decimal(item.market_value_cents)
              .dividedBy(totalVarDec)
              .times(100)
              .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
              .toNumber()
          : 0;

        return {
          asset_id: item.asset_id,
          ticker: item.ticker,
          name: item.name,
          asset_type: item.asset_type,
          quantity: item.quantity.toNumber(),
          current_price_cents: item.current_price_cents,
          market_value_cents: item.market_value_cents,
          unrealized_pnl_cents: item.unrealized_pnl_cents,
          unrealized_pnl_percent: unrealizedPct,
          allocation_percent: allocPct,
        };
      });

    const totalUnrealizedPercent =
      totalInvestedCents > 0
        ? new Decimal(totalUnrealizedPnlCents)
            .dividedBy(totalInvestedCents)
            .times(100)
            .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
            .toNumber()
        : 0;

    const positivePatrimonyTotal = rawMembersBreakdown.reduce(
      (sum, m) => sum + Math.max(0, m.total_patrimony_cents),
      0,
    );
    const positivePatrimonyDec = new Decimal(positivePatrimonyTotal);

    const membersBreakdown: FamilyMemberPatrimonyBreakdown[] = rawMembersBreakdown
      .map((item) => ({
        ...item,
        patrimony_share_percent:
          positivePatrimonyDec.gt(0) && item.total_patrimony_cents > 0
            ? new Decimal(item.total_patrimony_cents)
                .dividedBy(positivePatrimonyDec)
                .times(100)
                .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
                .toNumber()
            : 0,
      }))
      .sort((a, b) => b.total_patrimony_cents - a.total_patrimony_cents);

    return {
      reference_date: referenceDate,
      patrimony: {
        total_patrimony_cents: consolidated.total_patrimony_cents,
        cash_balance_cents: consolidated.cash_balance_cents,
        investment_value_cents: consolidated.investment_value_cents,
        total_invested_cents: totalInvestedCents,
        unrealized_pnl_cents: totalUnrealizedPnlCents,
        unrealized_pnl_percent: totalUnrealizedPercent,
        realized_pnl_cents: totalRealizedPnlCents,
        total_pnl_cents: totalUnrealizedPnlCents + totalRealizedPnlCents,
      },
      monthly_operational: {
        year,
        month,
        total_incomes_cents: monthlyIncomesCents,
        total_expenses_paid_cents: monthlyExpensesPaidCents,
        total_expenses_pending_cents: monthlyExpensesPendingCents,
        monthly_balance_cents: monthlyBalanceCents,
        open_invoices_total_cents: openInvoicesTotalCents,
        open_invoices_breakdown: openInvoicesBreakdown,
        monthly_account_expenses_cents: monthlyAccountExpensesCents,
        monthly_card_expenses_cents: monthlyCardExpensesCents,
      },
      dividends: {
        received_month_cents: dividendsMonthCents,
        received_year_cents: dividendsYearCents,
        projected_30_days_cents: dividendsProjected30Cents,
        total_projected_cents: dividendsTotalProjectedCents,
      },
      allocation,
      top_assets: topAssets,
      portfolio_assets_count: tickerMap.size,
      members_breakdown: membersBreakdown,
    };
  }

  async getDashboardEvolution(
    familyId: string,
    options: {
      period?: DashboardPeriod;
      memberId?: string;
      referenceDate?: string;
    } = {},
  ): Promise<FamilyDashboardEvolutionResponse> {
    const targetMembers = await this.resolveTargetMembers(familyId, options.memberId);
    const period: DashboardPeriod = options.period ?? '6m';
    const referenceDate = options.referenceDate ?? new Date().toISOString().slice(0, 10);

    const evolutions = await Promise.all(
      targetMembers.map((member) =>
        this.dashboardService.getEvolution(member.user_id, period, referenceDate),
      ),
    );

    if (evolutions.length === 1) {
      return evolutions[0]!;
    }

    const allDatesSet = new Set<string>();
    let earliestStart = referenceDate;

    for (const evo of evolutions) {
      if (evo.start_date < earliestStart) {
        earliestStart = evo.start_date;
      }
      for (const point of evo.points) {
        allDatesSet.add(point.reference_date);
      }
    }
    allDatesSet.add(referenceDate);

    const sortedDates = Array.from(allDatesSet).sort((a, b) => a.localeCompare(b));

    // Carry-forward index pointers per member series
    const pointers = evolutions.map(() => -1);
    const points: DashboardEvolutionPoint[] = sortedDates.map((date) => {
      let cashBalanceCents = 0;
      let investmentValueCents = 0;
      let totalPatrimonyCents = 0;
      let totalInvestedCents = 0;
      let unrealizedPnlCents = 0;
      let cumulativeContributionsCents = 0;

      evolutions.forEach((evo, idx) => {
        let ptr = pointers[idx]!;
        while (ptr + 1 < evo.points.length && evo.points[ptr + 1]!.reference_date <= date) {
          ptr += 1;
        }
        pointers[idx] = ptr;

        if (ptr >= 0) {
          const p = evo.points[ptr]!;
          cashBalanceCents += p.cash_balance_cents;
          investmentValueCents += p.investment_value_cents;
          totalPatrimonyCents += p.total_patrimony_cents;
          totalInvestedCents += p.total_invested_cents;
          unrealizedPnlCents += p.unrealized_pnl_cents;
          cumulativeContributionsCents += p.cumulative_contributions_cents;
        }
      });

      return {
        reference_date: date,
        label: formatShortDateLabel(date),
        cash_balance_cents: cashBalanceCents,
        investment_value_cents: investmentValueCents,
        total_patrimony_cents: totalPatrimonyCents,
        total_invested_cents: totalInvestedCents,
        unrealized_pnl_cents: unrealizedPnlCents,
        cumulative_contributions_cents: cumulativeContributionsCents,
      };
    });

    const firstPoint = points[0];
    const lastPoint = points[points.length - 1];
    const initialPatrimony = firstPoint ? firstPoint.total_patrimony_cents : 0;
    const finalPatrimony = lastPoint ? lastPoint.total_patrimony_cents : 0;
    const netContributions =
      (lastPoint ? lastPoint.cumulative_contributions_cents : 0) -
      (firstPoint ? firstPoint.cumulative_contributions_cents : 0);

    const periodGrowth = calculatePatrimonyGrowthDecomposition({
      initial_patrimony_cents: initialPatrimony,
      final_patrimony_cents: finalPatrimony,
      net_contributions_cents: netContributions,
    });

    return {
      period,
      start_date: earliestStart,
      end_date: referenceDate,
      points,
      period_growth: periodGrowth,
    };
  }

  async getDashboardEvents(
    familyId: string,
    options: { days?: number; memberId?: string; referenceDate?: string } = {},
  ): Promise<FamilyDashboardEventsResponse> {
    const targetMembers = await this.resolveTargetMembers(familyId, options.memberId);
    const referenceDate = options.referenceDate ?? new Date().toISOString().slice(0, 10);
    const days = options.days ?? 30;
    const windowEndDate = addDaysIso(referenceDate, days);

    const perMember = await Promise.all(
      targetMembers.map(async (member) => ({
        member: toMemberBasic(member),
        events: await this.dashboardService.getUpcomingEvents(member.user_id, referenceDate, days),
      })),
    );

    const upcomingDividends: FamilyUpcomingDividendEvent[] = [];
    const upcomingExpenses: FamilyUpcomingExpenseEvent[] = [];

    for (const entry of perMember) {
      for (const div of entry.events.upcoming_dividends) {
        upcomingDividends.push({ ...div, member: entry.member });
      }
      for (const exp of entry.events.upcoming_expenses) {
        upcomingExpenses.push({ ...exp, member: entry.member });
      }
    }

    upcomingDividends.sort((a, b) => a.due_date.localeCompare(b.due_date));
    upcomingExpenses.sort((a, b) => a.due_date.localeCompare(b.due_date));

    const events: FamilyDashboardUpcomingEvent[] = [...upcomingDividends, ...upcomingExpenses].sort(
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

  // --- Investments & Dividends ---

  async getInvestmentsPortfolio(
    familyId: string,
    options: { memberId?: string } = {},
  ): Promise<FamilyPortfolioResponse> {
    const targetMembers = await this.resolveTargetMembers(familyId, options.memberId);

    const perMember = await Promise.all(
      targetMembers.map(async (member) => ({
        member: toMemberBasic(member),
        portfolio: await this.investmentService.getPortfolio(member.user_id),
      })),
    );

    let totalMarketValueCents = 0;
    let totalCostBasisCents = 0;
    let totalUnrealizedPnlCents = 0;
    let totalRealizedPnlCents = 0;

    for (const entry of perMember) {
      totalMarketValueCents += entry.portfolio.summary.total_market_value_cents;
      totalCostBasisCents += entry.portfolio.summary.total_cost_basis_cents;
      totalUnrealizedPnlCents += entry.portfolio.summary.total_unrealized_pnl_cents;
      totalRealizedPnlCents += entry.portfolio.summary.total_realized_pnl_cents;
    }

    const totalMarketDec = new Decimal(totalMarketValueCents);
    const totalUnrealizedPercent =
      totalCostBasisCents > 0
        ? new Decimal(totalUnrealizedPnlCents)
            .dividedBy(totalCostBasisCents)
            .times(100)
            .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
            .toNumber()
        : 0;

    const positionsByMember: FamilyPortfolioItemByMember[] = [];
    const tickerMap = new Map<
      string,
      {
        ticker: string;
        name: string;
        asset_type: FamilyConsolidatedTickerPosition['asset_type'];
        quantity: Decimal;
        total_cost_cents: number;
        current_price_cents: number | null;
        price_reference_date: string | null;
        market_value_cents: number;
        unrealized_pnl_cents: number;
        realized_pnl_cents: number;
        holders: FamilyConsolidatedTickerPosition['holders'];
      }
    >();

    for (const entry of perMember) {
      for (const pos of entry.portfolio.positions) {
        const familyAlloc = totalMarketDec.gt(0)
          ? new Decimal(pos.market_value_cents)
              .dividedBy(totalMarketDec)
              .times(100)
              .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
              .toNumber()
          : 0;

        positionsByMember.push({
          ...pos,
          allocation_percent: familyAlloc,
          member: entry.member,
        });

        const tickerKey = pos.asset.ticker.toUpperCase();
        const existing = tickerMap.get(tickerKey);
        const holder = {
          member: entry.member,
          quantity: pos.quantity,
          market_value_cents: pos.market_value_cents,
          average_price_cents: pos.average_price_cents,
        };

        if (existing) {
          existing.quantity = existing.quantity.plus(pos.quantity);
          existing.total_cost_cents += pos.total_cost_cents;
          existing.market_value_cents += pos.market_value_cents;
          existing.unrealized_pnl_cents += pos.unrealized_pnl_cents;
          existing.realized_pnl_cents += pos.realized_pnl_cents;
          existing.holders.push(holder);

          if (
            pos.current_price_cents !== null &&
            (!existing.price_reference_date ||
              (pos.price_reference_date &&
                pos.price_reference_date >= existing.price_reference_date))
          ) {
            existing.current_price_cents = pos.current_price_cents;
            existing.price_reference_date = pos.price_reference_date;
          }
        } else {
          tickerMap.set(tickerKey, {
            ticker: tickerKey,
            name: pos.asset.name,
            asset_type: pos.asset.asset_type,
            quantity: new Decimal(pos.quantity),
            total_cost_cents: pos.total_cost_cents,
            current_price_cents: pos.current_price_cents,
            price_reference_date: pos.price_reference_date,
            market_value_cents: pos.market_value_cents,
            unrealized_pnl_cents: pos.unrealized_pnl_cents,
            realized_pnl_cents: pos.realized_pnl_cents,
            holders: [holder],
          });
        }
      }
    }

    positionsByMember.sort((a, b) => b.market_value_cents - a.market_value_cents);

    const consolidatedByTicker: FamilyConsolidatedTickerPosition[] = Array.from(tickerMap.values())
      .map((item) => {
        const avgPrice = item.quantity.gt(0)
          ? new Decimal(item.total_cost_cents)
              .dividedBy(item.quantity)
              .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
              .toNumber()
          : 0;
        const unrealizedPct =
          item.total_cost_cents > 0
            ? new Decimal(item.unrealized_pnl_cents)
                .dividedBy(item.total_cost_cents)
                .times(100)
                .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
                .toNumber()
            : 0;
        const allocPct = totalMarketDec.gt(0)
          ? new Decimal(item.market_value_cents)
              .dividedBy(totalMarketDec)
              .times(100)
              .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
              .toNumber()
          : 0;

        return {
          ticker: item.ticker,
          name: item.name,
          asset_type: item.asset_type,
          quantity: item.quantity.toNumber(),
          average_price_cents: avgPrice,
          total_cost_cents: item.total_cost_cents,
          current_price_cents: item.current_price_cents,
          price_reference_date: item.price_reference_date,
          market_value_cents: item.market_value_cents,
          unrealized_pnl_cents: item.unrealized_pnl_cents,
          unrealized_pnl_percent: unrealizedPct,
          realized_pnl_cents: item.realized_pnl_cents,
          allocation_percent: allocPct,
          holders: item.holders.sort((a, b) => b.market_value_cents - a.market_value_cents),
        };
      })
      .sort((a, b) => b.market_value_cents - a.market_value_cents);

    return {
      summary: {
        total_market_value_cents: totalMarketValueCents,
        total_cost_basis_cents: totalCostBasisCents,
        total_unrealized_pnl_cents: totalUnrealizedPnlCents,
        total_unrealized_pnl_percent: totalUnrealizedPercent,
        total_realized_pnl_cents: totalRealizedPnlCents,
        total_pnl_cents: totalUnrealizedPnlCents + totalRealizedPnlCents,
        assets_count: consolidatedByTicker.length,
      },
      positions_by_member: positionsByMember,
      consolidated_by_ticker: consolidatedByTicker,
    };
  }

  async getFixedIncome(
    familyId: string,
    options: { memberId?: string; referenceDate?: string } = {},
  ): Promise<FamilyFixedIncomeResponse> {
    const targetMembers = await this.resolveTargetMembers(familyId, options.memberId);
    const referenceDate = options.referenceDate ?? new Date().toISOString().slice(0, 10);

    const perMember = await Promise.all(
      targetMembers.map(async (member) => ({
        member: toMemberBasic(member),
        result: await this.fixedIncomeService.list(member.user_id, referenceDate),
      })),
    );

    const items: FamilyFixedIncomeItem[] = [];
    let totalPrincipal = 0;
    let totalCurrent = 0;

    for (const entry of perMember) {
      totalPrincipal += entry.result.summary.total_principal_cents;
      totalCurrent += entry.result.summary.total_current_value_cents;

      for (const item of entry.result.items) {
        items.push({
          ...item,
          member: entry.member,
          cdi_annual_rate_used: entry.result.settings.cdi_annual_rate,
        });
      }
    }

    items.sort((a, b) => b.current_value_cents - a.current_value_cents);

    return {
      items,
      summary: {
        total_principal_cents: totalPrincipal,
        total_current_value_cents: totalCurrent,
        total_yield_cents: totalCurrent - totalPrincipal,
        count: items.length,
      },
    };
  }

  async getDividends(
    familyId: string,
    options: { year?: number; memberId?: string; referenceDate?: string } = {},
  ): Promise<FamilyDividendsResponse> {
    const targetMembers = await this.resolveTargetMembers(familyId, options.memberId);
    const referenceDate = options.referenceDate ?? new Date().toISOString().slice(0, 10);
    const targetYear = options.year ?? Number(referenceDate.slice(0, 4));

    const perMember = await Promise.all(
      targetMembers.map(async (member) => {
        const [upcomingResp, historyResp, allMemberDividends] = await Promise.all([
          this.dividendService.getUpcoming(member.user_id, referenceDate, targetYear),
          this.dividendService.getHistory(member.user_id, targetYear),
          this.dividendService.listDividends(member.user_id, {}),
        ]);

        return {
          member: toMemberBasic(member),
          upcoming: upcomingResp.dividends,
          history: historyResp.dividends,
          all: allMemberDividends,
        };
      }),
    );

    const upcoming: FamilyDividendItem[] = [];
    const history: FamilyDividendItem[] = [];
    const allForMetrics: FamilyDividendItem[] = [];

    for (const entry of perMember) {
      for (const d of entry.upcoming) {
        upcoming.push({ ...d, member: entry.member });
      }
      for (const d of entry.history) {
        history.push({ ...d, member: entry.member });
      }
      for (const d of entry.all) {
        allForMetrics.push({ ...d, member: entry.member });
      }
    }

    upcoming.sort((a, b) => a.payment_date.localeCompare(b.payment_date));
    history.sort((a, b) => b.payment_date.localeCompare(a.payment_date));

    const metrics = aggregatePassiveIncome(allForMetrics, targetYear, referenceDate);

    return {
      year: targetYear,
      upcoming,
      history,
      metrics,
    };
  }
}
