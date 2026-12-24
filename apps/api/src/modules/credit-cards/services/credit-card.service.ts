import { AppError } from '../../../core/errors/app-error.js';
import { prisma, runTransaction, type DbClient } from '../../../database/prisma.js';
import { CashTransactionRepository } from '../../finance/repositories/cash-transaction.repository.js';
import { IncomeRepository } from '../../finance/repositories/income.repository.js';
import { RecurringRuleRepository } from '../../finance/repositories/recurring-rule.repository.js';
import { RecurrenceMaterializer } from '../../finance/services/recurrence-materializer.js';
import {
  CreditCardRepository,
  type CreateCreditCardDTO,
  type UpdateCreditCardDTO,
} from '../repositories/credit-card.repository.js';
import { InvoiceRepository } from '../repositories/invoice.repository.js';
import {
  addMonthsToYearMonth,
  clampDayInMonth,
  computeInvoiceDates,
  resolveInvoiceMonthForExpense,
  resolveInvoiceMonthsForFreeCash,
} from '../utils/invoice-dates.js';
import type {
  CreditCard,
  CreditCardAlert,
  CreditCardAnalytics,
  CreditCardAnalyticsFilter,
  CreditCardInvoiceDetails,
  CreditCardListResponse,
  CreditCardWithSummary,
  InvoiceAlertStatus,
  InvoiceSummary,
  MonthlyCategoryBreakdown,
  MonthlySpendingPoint,
} from '../types/index.js';

const MONTH_ABBR_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export {
  addMonthsToYearMonth,
  clampDayInMonth,
  computeInvoiceDates,
  resolveInvoiceMonthForExpense,
  resolveInvoiceMonthsForFreeCash,
};

function diffDaysIso(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const fromMs = Date.UTC(fy ?? 1970, (fm ?? 1) - 1, fd ?? 1);
  const toMs = Date.UTC(ty ?? 1970, (tm ?? 1) - 1, td ?? 1);
  return Math.round((toMs - fromMs) / (1000 * 60 * 60 * 24));
}

function formatInvoiceMonthLabel(competenceMonth: string): string {
  const [year, monthStr] = competenceMonth.split('-');
  const m = Number(monthStr);
  return `${MONTH_ABBR_PT[m - 1] ?? monthStr}/${year}`;
}

export class CreditCardService {
  private readonly cardRepo: CreditCardRepository;
  private readonly invoiceRepo: InvoiceRepository;
  private readonly cashTxRepo: CashTransactionRepository;
  private readonly recurringRuleRepo: RecurringRuleRepository;
  private readonly incomeRepo: IncomeRepository;
  private readonly recurrenceMaterializer: RecurrenceMaterializer;

  constructor(private readonly db: DbClient = prisma) {
    this.cardRepo = new CreditCardRepository(db);
    this.invoiceRepo = new InvoiceRepository(db);
    this.cashTxRepo = new CashTransactionRepository(db);
    this.recurringRuleRepo = new RecurringRuleRepository(db);
    this.incomeRepo = new IncomeRepository(db);
    this.recurrenceMaterializer = new RecurrenceMaterializer(db);
  }

  private async assertCardExists(userId: string, id: string): Promise<CreditCard> {
    const card = await this.cardRepo.findById(id, userId);
    if (!card) {
      throw AppError.notFound('Cartão de crédito não encontrado', 'CREDIT_CARD_NOT_FOUND');
    }
    return card;
  }

  private async buildInvoiceSummary(
    userId: string,
    card: CreditCard,
    competenceMonth: string,
    referenceDate: string,
  ): Promise<InvoiceSummary> {
    const [stored, totalCents] = await Promise.all([
      this.invoiceRepo.findByCardAndMonth(card.id, competenceMonth, userId),
      this.invoiceRepo.sumExpensesForInvoice(userId, card.id, competenceMonth),
    ]);
    const computed = computeInvoiceDates(competenceMonth, card.closing_day ?? 25, card.due_day ?? 5);
    const closingDate = stored?.closing_date ?? computed.closing_date;
    const dueDate = stored?.due_date ?? computed.due_date;
    const status = stored?.status ?? 'open';
    const daysUntilDue = diffDaysIso(referenceDate, dueDate);

    let alertStatus: InvoiceAlertStatus = 'open';
    if (status === 'paid') {
      alertStatus = 'paid';
    } else if (daysUntilDue < 0) {
      alertStatus = 'overdue';
    } else if (daysUntilDue <= 5) {
      alertStatus = 'due_soon';
    }

    return {
      competence_month: competenceMonth,
      closing_date: closingDate,
      due_date: dueDate,
      status,
      alert_status: alertStatus,
      days_until_due: daysUntilDue,
      total_cents: totalCents,
      paid_at: stored?.paid_at ?? null,
      paid_amount_cents: stored?.paid_amount_cents ?? null,
    };
  }

  private async computeVrAvailability(
    userId: string,
    card: CreditCard,
    targetMonth: string,
    referenceDate: string,
  ): Promise<{ usedLimitCents: number; availableLimitCents: number }> {
    const currentMonth = referenceDate.slice(0, 7);
    const [vrIncomes, spentUpToMonth, usedLimitCents] = await Promise.all([
      targetMonth === currentMonth
        ? this.invoiceRepo.sumVrIncomesUpToDate(userId, card.id, referenceDate)
        : this.invoiceRepo.sumVrIncomesUpToMonth(userId, card.id, targetMonth),
      this.invoiceRepo.sumVrExpensesUpToMonth(userId, card.id, targetMonth),
      this.invoiceRepo.sumExpensesForInvoice(userId, card.id, targetMonth),
    ]);

    const creditedCents = card.initial_balance_cents + vrIncomes;

    return {
      usedLimitCents,
      availableLimitCents: creditedCents - spentUpToMonth,
    };
  }

  async listCards(
    userId: string,
    referenceDate: string = new Date().toISOString().slice(0, 10),
  ): Promise<CreditCardListResponse> {
    const cards = await this.cardRepo.findAll(userId);

    const invoiceMonthsToEnsure = new Set<string>([referenceDate.slice(0, 7)]);
    for (const card of cards) {
      if (card.brand !== 'vr') {
        invoiceMonthsToEnsure.add(
          resolveInvoiceMonthForExpense(referenceDate, card.closing_day ?? 25),
        );
      }
    }
    for (const ym of invoiceMonthsToEnsure) {
      await this.recurrenceMaterializer.ensureForInvoiceMonth(userId, ym, referenceDate);
    }

    const cardsWithSummary: CreditCardWithSummary[] = [];
    for (const card of cards) {
      const currentMonth =
        card.brand === 'vr'
          ? referenceDate.slice(0, 7)
          : resolveInvoiceMonthForExpense(referenceDate, card.closing_day ?? 25);
      const currentInvoice = await this.buildInvoiceSummary(
        userId,
        card,
        currentMonth,
        referenceDate,
      );
      let usedLimitCents: number;
      let availableLimitCents: number;

      if (card.brand === 'vr') {
        const vr = await this.computeVrAvailability(userId, card, currentMonth, referenceDate);
        usedLimitCents = vr.usedLimitCents;
        availableLimitCents = vr.availableLimitCents;
      } else {
        usedLimitCents = await this.invoiceRepo.sumPendingByCard(userId, card.id, currentMonth);
        availableLimitCents = Math.max(0, card.limit_cents - usedLimitCents);
      }

      cardsWithSummary.push({
        ...card,
        current_invoice: currentInvoice,
        used_limit_cents: usedLimitCents,
        available_limit_cents: availableLimitCents,
      });
    }

    const openInvoicesTotalCents = cardsWithSummary
      .filter((card) => card.brand !== 'vr')
      .reduce((sum, card) => sum + card.used_limit_cents, 0);

    return {
      cards: cardsWithSummary,
      open_invoices_total_cents: openInvoicesTotalCents,
    };
  }

  async listAlerts(
    userId: string,
    referenceDate: string = new Date().toISOString().slice(0, 10),
  ): Promise<CreditCardAlert[]> {
    const cards = await this.cardRepo.findAll(userId);
    const refMonth = referenceDate.slice(0, 7);
    await this.recurrenceMaterializer.ensureForInvoiceMonth(userId, refMonth, referenceDate);
    await this.recurrenceMaterializer.ensureForInvoiceMonth(
      userId,
      addMonthsToYearMonth(refMonth, 1),
      referenceDate,
    );
    const alerts: CreditCardAlert[] = [];

    for (const card of cards) {
      if (card.brand === 'vr') continue;
      const pendingMonths = await this.invoiceRepo.listDistinctPendingMonthsByCard(userId, card.id);
      for (const item of pendingMonths) {
        if (item.total_cents <= 0) continue;
        const summary = await this.buildInvoiceSummary(
          userId,
          card,
          item.invoice_month,
          referenceDate,
        );
        if (summary.alert_status === 'overdue' || summary.alert_status === 'due_soon') {
          alerts.push({
            credit_card_id: card.id,
            card_name: card.name,
            card_brand: card.brand,
            last_four: card.last_four,
            competence_month: item.invoice_month,
            closing_date: summary.closing_date,
            due_date: summary.due_date,
            total_cents: summary.total_cents,
            alert_status: summary.alert_status,
            days_until_due: summary.days_until_due,
          });
        }
      }
    }

    return alerts.sort((a, b) => a.days_until_due - b.days_until_due);
  }

  private async syncVrIncome(userId: string, card: CreditCard): Promise<void> {
    if (card.brand !== 'vr') {
      const linkedIncomes = await this.db.income.findMany({
        where: { credit_card_id: card.id, user_id: userId },
        select: { id: true },
      });
      for (const inc of linkedIncomes) {
        await this.cashTxRepo.deleteByReference(userId, 'income', inc.id);
      }
      await this.db.income.deleteMany({
        where: { credit_card_id: card.id, user_id: userId },
      });
      await this.recurringRuleRepo.deleteByCreditCardId(userId, card.id, 'income');
      return;
    }

    const rechargeDay = card.recharge_day ?? 1;
    const yearMonth = new Date().toISOString().slice(0, 7);
    const year = Number(yearMonth.slice(0, 4));
    const month = Number(yearMonth.slice(5, 7));
    const receivedDate = clampDayInMonth(year, month, rechargeDay);
    const description = `Recarga VR - ${card.name}`;

    const existingRules = await this.recurringRuleRepo.findByCreditCardId(
      userId,
      card.id,
      'income',
    );
    if (existingRules.length > 0) {
      const rule = existingRules[0]!;
      await this.recurringRuleRepo.update(userId, rule.id, {
        description,
        amount_cents: card.limit_cents,
        day_of_month: rechargeDay,
        start_date: rule.start_date > receivedDate ? receivedDate : rule.start_date,
      });

      const currentMonthIncome = await this.db.income.findFirst({
        where: {
          recurrence_rule_id: rule.id,
          occurrence_month: yearMonth,
          user_id: userId,
        },
        select: { id: true },
      });

      if (currentMonthIncome) {
        await this.incomeRepo.update(userId, currentMonthIncome.id, {
          description,
          amount_cents: card.limit_cents,
          received_date: receivedDate,
        });
        // Recarga VR é isolada no saldo do cartão VR e não deve gerar entrada no caixa da conta
        await this.cashTxRepo.deleteByReference(userId, 'income', currentMonthIncome.id);
      } else {
        await this.recurrenceMaterializer.ensureForMonth(userId, year, month);
      }
      return;
    }

    const categories = await this.db.financialCategory.findMany({
      where: { user_id: userId, category_type: 'income' },
      orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }],
      select: { id: true, fallback_key: true },
    });
    const category =
      categories.find((c) => c.fallback_key !== 'income_other') ?? categories[0];

    if (!category) return;

    await this.recurringRuleRepo.create(userId, {
      kind: 'income',
      description,
      amount_cents: card.limit_cents,
      category_id: category.id,
      frequency: 'monthly',
      day_of_month: rechargeDay,
      start_date: receivedDate,
      credit_card_id: card.id,
    });
    await this.recurrenceMaterializer.ensureForMonth(userId, year, month);
  }

  async createCard(userId: string, dto: CreateCreditCardDTO): Promise<CreditCard> {
    const created = await this.cardRepo.create(userId, dto);
    await this.syncVrIncome(userId, created);
    return created;
  }

  async updateCard(userId: string, id: string, dto: UpdateCreditCardDTO): Promise<CreditCard> {
    await this.assertCardExists(userId, id);
    const updated = await this.cardRepo.update(userId, id, dto);
    if (!updated) {
      throw AppError.notFound('Cartão de crédito não encontrado', 'CREDIT_CARD_NOT_FOUND');
    }
    await this.syncVrIncome(userId, updated);
    return updated;
  }

  async deleteCard(userId: string, id: string): Promise<void> {
    await this.assertCardExists(userId, id);
    const linkedIncomes = await this.db.income.findMany({
      where: { credit_card_id: id, user_id: userId },
      select: { id: true },
    });
    for (const inc of linkedIncomes) {
      await this.cashTxRepo.deleteByReference(userId, 'income', inc.id);
    }
    await this.cardRepo.delete(userId, id);
  }

  async getInvoiceDetails(
    userId: string,
    cardId: string,
    competenceMonth: string,
    referenceDate: string = new Date().toISOString().slice(0, 10),
  ): Promise<CreditCardInvoiceDetails> {
    const card = await this.assertCardExists(userId, cardId);
    const currentMonth = referenceDate.slice(0, 7);
    if (card.brand === 'vr' && competenceMonth > currentMonth) {
      await this.recurrenceMaterializer.ensureForRange(
        userId,
        `${currentMonth}-01`,
        `${competenceMonth}-28`,
        referenceDate,
      );
    } else {
      await this.recurrenceMaterializer.ensureForInvoiceMonth(
        userId,
        competenceMonth,
        referenceDate,
      );
    }

    const [invoice, expenses] = await Promise.all([
      this.buildInvoiceSummary(userId, card, competenceMonth, referenceDate),
      this.invoiceRepo.listExpensesForInvoice(userId, cardId, competenceMonth),
    ]);
    const currentInvoiceMonth = resolveInvoiceMonthForExpense(
      referenceDate,
      card.closing_day ?? 25,
    );

    let usedLimitCents: number;
    let availableLimitCents: number;
    if (card.brand === 'vr') {
      const vr = await this.computeVrAvailability(userId, card, competenceMonth, referenceDate);
      usedLimitCents = vr.usedLimitCents;
      availableLimitCents = vr.availableLimitCents;
    } else {
      usedLimitCents = await this.invoiceRepo.sumPendingByCard(
        userId,
        cardId,
        currentInvoiceMonth,
      );
      availableLimitCents = Math.max(0, card.limit_cents - usedLimitCents);
    }

    return {
      card,
      invoice,
      expenses,
      used_limit_cents: usedLimitCents,
      available_limit_cents: availableLimitCents,
    };
  }

  async payInvoice(
    userId: string,
    cardId: string,
    competenceMonth: string,
    options: { paid_date?: string; create_cash_transaction?: boolean } = {},
  ): Promise<CreditCardInvoiceDetails> {
    const card = await this.assertCardExists(userId, cardId);
    if (card.brand === 'vr') {
      throw AppError.badRequest(
        'Cartões VR não possuem fatura para pagamento em conta',
        'VR_CARD_INVOICE_NOT_PAYABLE',
      );
    }
    await this.recurrenceMaterializer.ensureForInvoiceMonth(userId, competenceMonth);
    const paidDate = options.paid_date ?? new Date().toISOString().slice(0, 10);
    const createCashTx = options.create_cash_transaction ?? true;

    await runTransaction(async (tx) => {
      const totalCents = await this.invoiceRepo.sumExpensesForInvoice(
        userId,
        cardId,
        competenceMonth,
        tx,
      );
      const { closing_date, due_date } = computeInvoiceDates(
        competenceMonth,
        card.closing_day ?? 25,
        card.due_day ?? 5,
      );

      const invoice = await this.invoiceRepo.upsert(
        userId,
        {
          credit_card_id: cardId,
          competence_month: competenceMonth,
          closing_date,
          due_date,
          status: 'paid',
          paid_at: paidDate,
          paid_amount_cents: totalCents,
        },
        tx,
      );

      await this.invoiceRepo.updateExpensesPaymentStatus(
        userId,
        cardId,
        competenceMonth,
        'paid',
        tx,
      );

      // Remove eventual saída anterior dessa fatura e cria uma única saída consolidada
      await this.cashTxRepo.deleteByReference(userId, 'expense', invoice.id, tx);
      if (createCashTx && totalCents > 0) {
        await this.cashTxRepo.create(
          userId,
          {
            transaction_type: 'outflow',
            amount_cents: totalCents,
            transaction_date: paidDate,
            description: `Fatura ${card.name} (${formatInvoiceMonthLabel(competenceMonth)})`,
            reference_type: 'expense',
            reference_id: invoice.id,
          },
          tx,
        );
      }
    });

    return this.getInvoiceDetails(userId, cardId, competenceMonth);
  }

  async reopenInvoice(
    userId: string,
    cardId: string,
    competenceMonth: string,
  ): Promise<CreditCardInvoiceDetails> {
    const card = await this.assertCardExists(userId, cardId);
    if (card.brand === 'vr') {
      throw AppError.badRequest(
        'Cartões VR não possuem fatura para reabertura',
        'VR_CARD_INVOICE_NOT_PAYABLE',
      );
    }

    await runTransaction(async (tx) => {
      const existing = await this.invoiceRepo.findByCardAndMonth(
        cardId,
        competenceMonth,
        userId,
        tx,
      );
      const { closing_date, due_date } = computeInvoiceDates(
        competenceMonth,
        card.closing_day ?? 25,
        card.due_day ?? 5,
      );

      if (existing) {
        await this.cashTxRepo.deleteByReference(userId, 'expense', existing.id, tx);
      }

      await this.invoiceRepo.upsert(
        userId,
        {
          credit_card_id: cardId,
          competence_month: competenceMonth,
          closing_date,
          due_date,
          status: 'open',
          paid_at: null,
          paid_amount_cents: null,
        },
        tx,
      );

      await this.invoiceRepo.updateExpensesPaymentStatus(
        userId,
        cardId,
        competenceMonth,
        'pending',
        tx,
      );
    });

    return this.getInvoiceDetails(userId, cardId, competenceMonth);
  }

  async getAnalytics(
    userId: string,
    cardId: string,
    filter: CreditCardAnalyticsFilter,
  ): Promise<CreditCardAnalytics> {
    await this.assertCardExists(userId, cardId);

    const { mode, year } = filter;
    const monthNum = mode === 'month' ? (filter.month ?? 1) : undefined;
    const targetMonth = monthNum ? `${year}-${pad2(monthNum)}` : null;

    if (targetMonth) {
      await this.recurrenceMaterializer.ensureForInvoiceMonth(userId, targetMonth);
    } else {
      await this.recurrenceMaterializer.ensureForRange(userId, `${year - 1}-12-01`, `${year}-12-31`);
    }

    type AnalyticsRow = {
      month: string;
      category_id: string;
      category_name: string;
      category_color: string | null;
      total_cents: bigint | number;
    };

    const monthlyCategoryRows = targetMonth
      ? await this.db.$queryRaw<AnalyticsRow[]>`
          SELECT
            COALESCE(e.invoice_month, SUBSTRING(e.expense_date, 1, 7)) AS month,
            COALESCE(e.category_id, 'uncategorized') AS category_id,
            COALESCE(c.name, 'Sem categoria') AS category_name,
            c.color AS category_color,
            COALESCE(SUM(e.amount_cents), 0) AS total_cents
          FROM "expenses" e
          LEFT JOIN "financial_categories" c ON c.id = e.category_id AND c.user_id = e.user_id
          WHERE e.user_id = ${userId}
            AND e.credit_card_id = ${cardId}
            AND COALESCE(e.invoice_month, SUBSTRING(e.expense_date, 1, 7)) = ${targetMonth}
          GROUP BY
            COALESCE(e.invoice_month, SUBSTRING(e.expense_date, 1, 7)),
            COALESCE(e.category_id, 'uncategorized'),
            COALESCE(c.name, 'Sem categoria'),
            c.color
          ORDER BY month ASC, total_cents DESC
        `
      : await this.db.$queryRaw<AnalyticsRow[]>`
          SELECT
            COALESCE(e.invoice_month, SUBSTRING(e.expense_date, 1, 7)) AS month,
            COALESCE(e.category_id, 'uncategorized') AS category_id,
            COALESCE(c.name, 'Sem categoria') AS category_name,
            c.color AS category_color,
            COALESCE(SUM(e.amount_cents), 0) AS total_cents
          FROM "expenses" e
          LEFT JOIN "financial_categories" c ON c.id = e.category_id AND c.user_id = e.user_id
          WHERE e.user_id = ${userId}
            AND e.credit_card_id = ${cardId}
            AND COALESCE(e.invoice_month, SUBSTRING(e.expense_date, 1, 7)) LIKE ${`${year}-%`}
          GROUP BY
            COALESCE(e.invoice_month, SUBSTRING(e.expense_date, 1, 7)),
            COALESCE(e.category_id, 'uncategorized'),
            COALESCE(c.name, 'Sem categoria'),
            c.color
          ORDER BY month ASC, total_cents DESC
        `;

    const monthMap = new Map<string, MonthlySpendingPoint>();
    if (mode === 'year') {
      for (let m = 1; m <= 12; m += 1) {
        const ym = `${year}-${pad2(m)}`;
        monthMap.set(ym, { month: ym, total_cents: 0, by_category: [] });
      }
    }

    const categoryTotals = new Map<
      string,
      {
        category_id: string;
        category_name: string;
        category_color: string | null;
        total_cents: number;
      }
    >();

    for (const row of monthlyCategoryRows) {
      const amount = Number(row.total_cents);
      let point = monthMap.get(row.month);
      if (!point) {
        point = { month: row.month, total_cents: 0, by_category: [] };
        monthMap.set(row.month, point);
      }

      const breakdown: MonthlyCategoryBreakdown = {
        category_id: row.category_id,
        category_name: row.category_name,
        category_color: row.category_color,
        total_cents: amount,
      };
      point.by_category.push(breakdown);
      point.total_cents += amount;

      const existingCat = categoryTotals.get(row.category_id);
      if (existingCat) {
        existingCat.total_cents += amount;
      } else {
        categoryTotals.set(row.category_id, {
          category_id: row.category_id,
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
    };
  }
}
