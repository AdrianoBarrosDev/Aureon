import type { DatabaseSync } from 'node:sqlite';
import { AppError } from '../../../core/errors/app-error.js';
import { getDatabase, runTransaction } from '../../../database/connection.js';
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

  constructor(private readonly db: DatabaseSync = getDatabase()) {
    this.cardRepo = new CreditCardRepository(db);
    this.invoiceRepo = new InvoiceRepository(db);
    this.cashTxRepo = new CashTransactionRepository(db);
    this.recurringRuleRepo = new RecurringRuleRepository(db);
    this.incomeRepo = new IncomeRepository(db);
    this.recurrenceMaterializer = new RecurrenceMaterializer(db);
  }

  private assertCardExists(userId: string, id: string): CreditCard {
    const card = this.cardRepo.findById(id, userId);
    if (!card) {
      throw AppError.notFound('Cartão de crédito não encontrado', 'CREDIT_CARD_NOT_FOUND');
    }
    return card;
  }

  private buildInvoiceSummary(
    userId: string,
    card: CreditCard,
    competenceMonth: string,
    referenceDate: string,
  ): InvoiceSummary {
    const stored = this.invoiceRepo.findByCardAndMonth(card.id, competenceMonth, userId);
    const computed = computeInvoiceDates(competenceMonth, card.closing_day ?? 25, card.due_day ?? 5);
    const closingDate = stored?.closing_date ?? computed.closing_date;
    const dueDate = stored?.due_date ?? computed.due_date;
    const status = stored?.status ?? 'open';
    const totalCents = this.invoiceRepo.sumExpensesForInvoice(userId, card.id, competenceMonth);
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

  private computeVrAvailability(
    userId: string,
    card: CreditCard,
    targetMonth: string,
    referenceDate: string,
  ): { usedLimitCents: number; availableLimitCents: number } {
    const currentMonth = referenceDate.slice(0, 7);
    const creditedCents =
      targetMonth === currentMonth
        ? card.initial_balance_cents +
          this.invoiceRepo.sumVrIncomesUpToDate(userId, card.id, referenceDate)
        : card.initial_balance_cents +
          this.invoiceRepo.sumVrIncomesUpToMonth(userId, card.id, targetMonth);
    const spentUpToMonth = this.invoiceRepo.sumVrExpensesUpToMonth(userId, card.id, targetMonth);
    const usedLimitCents = this.invoiceRepo.sumExpensesForInvoice(userId, card.id, targetMonth);

    return {
      usedLimitCents,
      availableLimitCents: creditedCents - spentUpToMonth,
    };
  }

  listCards(
    userId: string,
    referenceDate: string = new Date().toISOString().slice(0, 10),
  ): CreditCardListResponse {
    const cards = this.cardRepo.findAll(userId);

    const invoiceMonthsToEnsure = new Set<string>([referenceDate.slice(0, 7)]);
    for (const card of cards) {
      if (card.brand !== 'vr') {
        invoiceMonthsToEnsure.add(resolveInvoiceMonthForExpense(referenceDate, card.closing_day ?? 25));
      }
    }
    for (const ym of invoiceMonthsToEnsure) {
      this.recurrenceMaterializer.ensureForInvoiceMonth(userId, ym, referenceDate);
    }

    const cardsWithSummary: CreditCardWithSummary[] = cards.map((card) => {
      const currentMonth =
        card.brand === 'vr'
          ? referenceDate.slice(0, 7)
          : resolveInvoiceMonthForExpense(referenceDate, card.closing_day ?? 25);
      const currentInvoice = this.buildInvoiceSummary(userId, card, currentMonth, referenceDate);
      const { usedLimitCents, availableLimitCents } =
        card.brand === 'vr'
          ? this.computeVrAvailability(userId, card, currentMonth, referenceDate)
          : (() => {
              const used = this.invoiceRepo.sumPendingByCard(userId, card.id, currentMonth);
              return {
                usedLimitCents: used,
                availableLimitCents: Math.max(0, card.limit_cents - used),
              };
            })();

      return {
        ...card,
        current_invoice: currentInvoice,
        used_limit_cents: usedLimitCents,
        available_limit_cents: availableLimitCents,
      };
    });

    const openInvoicesTotalCents = cardsWithSummary
      .filter((card) => card.brand !== 'vr')
      .reduce((sum, card) => sum + card.used_limit_cents, 0);

    return {
      cards: cardsWithSummary,
      open_invoices_total_cents: openInvoicesTotalCents,
    };
  }

  listAlerts(
    userId: string,
    referenceDate: string = new Date().toISOString().slice(0, 10),
  ): CreditCardAlert[] {
    const cards = this.cardRepo.findAll(userId);
    const refMonth = referenceDate.slice(0, 7);
    this.recurrenceMaterializer.ensureForInvoiceMonth(userId, refMonth, referenceDate);
    this.recurrenceMaterializer.ensureForInvoiceMonth(
      userId,
      addMonthsToYearMonth(refMonth, 1),
      referenceDate,
    );
    const alerts: CreditCardAlert[] = [];

    for (const card of cards) {
      if (card.brand === 'vr') continue;
      const pendingMonths = this.invoiceRepo.listDistinctPendingMonthsByCard(userId, card.id);
      for (const item of pendingMonths) {
        if (item.total_cents <= 0) continue;
        const summary = this.buildInvoiceSummary(userId, card, item.invoice_month, referenceDate);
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

  private syncVrIncome(userId: string, card: CreditCard): void {
    if (card.brand !== 'vr') {
      const linkedIncomes = this.db
        .prepare('SELECT id FROM income WHERE credit_card_id = ? AND user_id = ?')
        .all(card.id, userId) as Array<{ id: string }>;
      for (const inc of linkedIncomes) {
        this.cashTxRepo.deleteByReference(userId, 'income', inc.id);
      }
      this.db
        .prepare('DELETE FROM income WHERE credit_card_id = ? AND user_id = ?')
        .run(card.id, userId);
      this.recurringRuleRepo.deleteByCreditCardId(userId, card.id, 'income');
      return;
    }

    const rechargeDay = card.recharge_day ?? 1;
    const yearMonth = new Date().toISOString().slice(0, 7);
    const year = Number(yearMonth.slice(0, 4));
    const month = Number(yearMonth.slice(5, 7));
    const receivedDate = clampDayInMonth(year, month, rechargeDay);
    const description = `Recarga VR - ${card.name}`;

    const existingRules = this.recurringRuleRepo.findByCreditCardId(userId, card.id, 'income');
    if (existingRules.length > 0) {
      const rule = existingRules[0]!;
      this.recurringRuleRepo.update(userId, rule.id, {
        description,
        amount_cents: card.limit_cents,
        day_of_month: rechargeDay,
        start_date: rule.start_date > receivedDate ? receivedDate : rule.start_date,
      });

      const currentMonthIncome = this.db
        .prepare(
          'SELECT id FROM income WHERE recurrence_rule_id = ? AND occurrence_month = ? AND user_id = ?',
        )
        .get(rule.id, yearMonth, userId) as { id: string } | undefined;

      if (currentMonthIncome) {
        this.incomeRepo.update(userId, currentMonthIncome.id, {
          description,
          amount_cents: card.limit_cents,
          received_date: receivedDate,
        });
        this.cashTxRepo.deleteByReference(userId, 'income', currentMonthIncome.id);
        this.cashTxRepo.create(userId, {
          transaction_type: 'inflow',
          amount_cents: card.limit_cents,
          transaction_date: receivedDate,
          description,
          reference_type: 'income',
          reference_id: currentMonthIncome.id,
        });
      } else {
        this.recurrenceMaterializer.ensureForMonth(userId, year, month);
      }
      return;
    }

    const category = this.db
      .prepare(
        "SELECT id FROM financial_categories WHERE user_id = ? AND category_type = 'income' ORDER BY CASE WHEN fallback_key = 'income_other' THEN 1 ELSE 0 END, is_default DESC, created_at ASC LIMIT 1",
      )
      .get(userId) as { id: string } | undefined;

    if (!category) return;

    this.recurringRuleRepo.create(userId, {
      kind: 'income',
      description,
      amount_cents: card.limit_cents,
      category_id: category.id,
      frequency: 'monthly',
      day_of_month: rechargeDay,
      start_date: receivedDate,
      credit_card_id: card.id,
    });
    this.recurrenceMaterializer.ensureForMonth(userId, year, month);
  }

  createCard(userId: string, dto: CreateCreditCardDTO): CreditCard {
    const created = this.cardRepo.create(userId, dto);
    this.syncVrIncome(userId, created);
    return created;
  }

  updateCard(userId: string, id: string, dto: UpdateCreditCardDTO): CreditCard {
    this.assertCardExists(userId, id);
    const updated = this.cardRepo.update(userId, id, dto);
    if (!updated) {
      throw AppError.notFound('Cartão de crédito não encontrado', 'CREDIT_CARD_NOT_FOUND');
    }
    this.syncVrIncome(userId, updated);
    return updated;
  }

  deleteCard(userId: string, id: string): void {
    this.assertCardExists(userId, id);
    const linkedIncomes = this.db
      .prepare('SELECT id FROM income WHERE credit_card_id = ? AND user_id = ?')
      .all(id, userId) as Array<{ id: string }>;
    for (const inc of linkedIncomes) {
      this.cashTxRepo.deleteByReference(userId, 'income', inc.id);
    }
    this.cardRepo.delete(userId, id);
  }

  getInvoiceDetails(
    userId: string,
    cardId: string,
    competenceMonth: string,
    referenceDate: string = new Date().toISOString().slice(0, 10),
  ): CreditCardInvoiceDetails {
    const card = this.assertCardExists(userId, cardId);
    const currentMonth = referenceDate.slice(0, 7);
    if (card.brand === 'vr' && competenceMonth > currentMonth) {
      this.recurrenceMaterializer.ensureForRange(
        userId,
        `${currentMonth}-01`,
        `${competenceMonth}-28`,
        referenceDate,
      );
    } else {
      this.recurrenceMaterializer.ensureForInvoiceMonth(userId, competenceMonth, referenceDate);
    }
    const invoice = this.buildInvoiceSummary(userId, card, competenceMonth, referenceDate);
    const expenses = this.invoiceRepo.listExpensesForInvoice(userId, cardId, competenceMonth);
    const currentInvoiceMonth = resolveInvoiceMonthForExpense(referenceDate, card.closing_day ?? 25);
    const { usedLimitCents, availableLimitCents } =
      card.brand === 'vr'
        ? this.computeVrAvailability(userId, card, competenceMonth, referenceDate)
        : (() => {
            const used = this.invoiceRepo.sumPendingByCard(userId, cardId, currentInvoiceMonth);
            return {
              usedLimitCents: used,
              availableLimitCents: Math.max(0, card.limit_cents - used),
            };
          })();

    return {
      card,
      invoice,
      expenses,
      used_limit_cents: usedLimitCents,
      available_limit_cents: availableLimitCents,
    };
  }

  payInvoice(
    userId: string,
    cardId: string,
    competenceMonth: string,
    options: { paid_date?: string; create_cash_transaction?: boolean } = {},
  ): CreditCardInvoiceDetails {
    const card = this.assertCardExists(userId, cardId);
    if (card.brand === 'vr') {
      throw AppError.badRequest(
        'Cartões VR não possuem fatura para pagamento em conta',
        'VR_CARD_INVOICE_NOT_PAYABLE',
      );
    }
    this.recurrenceMaterializer.ensureForInvoiceMonth(userId, competenceMonth);
    const paidDate = options.paid_date ?? new Date().toISOString().slice(0, 10);
    const createCashTx = options.create_cash_transaction ?? true;

    runTransaction(() => {
      const totalCents = this.invoiceRepo.sumExpensesForInvoice(userId, cardId, competenceMonth);
      const { closing_date, due_date } = computeInvoiceDates(
        competenceMonth,
        card.closing_day ?? 25,
        card.due_day ?? 5,
      );

      const invoice = this.invoiceRepo.upsert(userId, {
        credit_card_id: cardId,
        competence_month: competenceMonth,
        closing_date,
        due_date,
        status: 'paid',
        paid_at: paidDate,
        paid_amount_cents: totalCents,
      });

      this.invoiceRepo.updateExpensesPaymentStatus(userId, cardId, competenceMonth, 'paid');

      // Remove eventual saída anterior dessa fatura e cria uma única saída consolidada
      this.cashTxRepo.deleteByReference(userId, 'expense', invoice.id);
      if (createCashTx && totalCents > 0) {
        this.cashTxRepo.create(userId, {
          transaction_type: 'outflow',
          amount_cents: totalCents,
          transaction_date: paidDate,
          description: `Fatura ${card.name} (${formatInvoiceMonthLabel(competenceMonth)})`,
          reference_type: 'expense',
          reference_id: invoice.id,
        });
      }
    }, this.db);

    return this.getInvoiceDetails(userId, cardId, competenceMonth);
  }

  reopenInvoice(
    userId: string,
    cardId: string,
    competenceMonth: string,
  ): CreditCardInvoiceDetails {
    const card = this.assertCardExists(userId, cardId);
    if (card.brand === 'vr') {
      throw AppError.badRequest(
        'Cartões VR não possuem fatura para reabertura',
        'VR_CARD_INVOICE_NOT_PAYABLE',
      );
    }

    runTransaction(() => {
      const existing = this.invoiceRepo.findByCardAndMonth(cardId, competenceMonth, userId);
      const { closing_date, due_date } = computeInvoiceDates(
        competenceMonth,
        card.closing_day ?? 25,
        card.due_day ?? 5,
      );

      if (existing) {
        this.cashTxRepo.deleteByReference(userId, 'expense', existing.id);
      }

      this.invoiceRepo.upsert(userId, {
        credit_card_id: cardId,
        competence_month: competenceMonth,
        closing_date,
        due_date,
        status: 'open',
        paid_at: null,
        paid_amount_cents: null,
      });

      this.invoiceRepo.updateExpensesPaymentStatus(userId, cardId, competenceMonth, 'pending');
    }, this.db);

    return this.getInvoiceDetails(userId, cardId, competenceMonth);
  }

  getAnalytics(
    userId: string,
    cardId: string,
    filter: CreditCardAnalyticsFilter,
  ): CreditCardAnalytics {
    this.assertCardExists(userId, cardId);

    const { mode, year } = filter;
    const monthNum = mode === 'month' ? (filter.month ?? 1) : undefined;
    const targetMonth = monthNum ? `${year}-${pad2(monthNum)}` : null;

    if (targetMonth) {
      this.recurrenceMaterializer.ensureForInvoiceMonth(userId, targetMonth);
    } else {
      this.recurrenceMaterializer.ensureForRange(userId, `${year - 1}-12-01`, `${year}-12-31`);
    }

    const whereClause = targetMonth
      ? `e.user_id = ? AND e.credit_card_id = ? AND COALESCE(e.invoice_month, strftime('%Y-%m', e.expense_date)) = ?`
      : `e.user_id = ? AND e.credit_card_id = ? AND COALESCE(e.invoice_month, strftime('%Y-%m', e.expense_date)) LIKE ?`;
    const params = targetMonth ? [userId, cardId, targetMonth] : [userId, cardId, `${year}-%`];

    const monthlyCategoryRows = this.db
      .prepare(
        `
        SELECT
          COALESCE(e.invoice_month, strftime('%Y-%m', e.expense_date)) AS month,
          COALESCE(e.category_id, 'uncategorized') AS category_id,
          COALESCE(c.name, 'Sem categoria') AS category_name,
          c.color AS category_color,
          CAST(COALESCE(SUM(e.amount_cents), 0) AS INTEGER) AS total_cents
        FROM expenses e
        LEFT JOIN financial_categories c ON c.id = e.category_id AND c.user_id = e.user_id
        WHERE ${whereClause}
        GROUP BY
          month,
          COALESCE(e.category_id, 'uncategorized'),
          COALESCE(c.name, 'Sem categoria'),
          c.color
        ORDER BY month ASC, total_cents DESC
      `,
      )
      .all(...params) as Array<{
      month: string;
      category_id: string;
      category_name: string;
      category_color: string | null;
      total_cents: number;
    }>;

    const monthMap = new Map<string, MonthlySpendingPoint>();
    if (mode === 'year') {
      for (let m = 1; m <= 12; m += 1) {
        const ym = `${year}-${pad2(m)}`;
        monthMap.set(ym, { month: ym, total_cents: 0, by_category: [] });
      }
    }

    const categoryTotals = new Map<
      string,
      { category_id: string; category_name: string; category_color: string | null; total_cents: number }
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
