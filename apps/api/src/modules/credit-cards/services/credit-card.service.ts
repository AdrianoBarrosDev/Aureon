import type { DatabaseSync } from 'node:sqlite';
import { AppError } from '../../../core/errors/app-error.js';
import { getDatabase, runTransaction } from '../../../database/connection.js';
import { CashTransactionRepository } from '../../finance/repositories/cash-transaction.repository.js';
import {
  CreditCardRepository,
  type CreateCreditCardDTO,
  type UpdateCreditCardDTO,
} from '../repositories/credit-card.repository.js';
import { InvoiceRepository } from '../repositories/invoice.repository.js';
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

export function addMonthsToYearMonth(yearMonth: string, offset: number): string {
  const [yStr, mStr] = yearMonth.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const dt = new Date(Date.UTC(y, m - 1 + offset, 1));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}`;
}

export function clampDayInMonth(year: number, month: number, day: number): string {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const safeDay = Math.min(Math.max(1, day), lastDay);
  return `${year}-${pad2(month)}-${pad2(safeDay)}`;
}

export function computeInvoiceDates(
  competenceMonth: string,
  closingDay: number,
  dueDay: number,
): { closing_date: string; due_date: string } {
  const [yStr, mStr] = competenceMonth.split('-');
  const year = Number(yStr);
  const month = Number(mStr);

  const closingDate = clampDayInMonth(year, month, closingDay);

  if (dueDay <= closingDay) {
    const nextMonth = addMonthsToYearMonth(competenceMonth, 1);
    const [nyStr, nmStr] = nextMonth.split('-');
    return {
      closing_date: closingDate,
      due_date: clampDayInMonth(Number(nyStr), Number(nmStr), dueDay),
    };
  }

  return {
    closing_date: closingDate,
    due_date: clampDayInMonth(year, month, dueDay),
  };
}

export function resolveInvoiceMonthForExpense(expenseDate: string, closingDay: number): string {
  const year = Number(expenseDate.slice(0, 4));
  const month = Number(expenseDate.slice(5, 7));
  const day = Number(expenseDate.slice(8, 10));
  const baseMonth = `${year}-${pad2(month)}`;
  return day >= closingDay ? addMonthsToYearMonth(baseMonth, 1) : baseMonth;
}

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

  constructor(private readonly db: DatabaseSync = getDatabase()) {
    this.cardRepo = new CreditCardRepository(db);
    this.invoiceRepo = new InvoiceRepository(db);
    this.cashTxRepo = new CashTransactionRepository(db);
  }

  private assertCardExists(id: string): CreditCard {
    const card = this.cardRepo.findById(id);
    if (!card) {
      throw AppError.notFound('Cartão de crédito não encontrado', 'CREDIT_CARD_NOT_FOUND');
    }
    return card;
  }

  private buildInvoiceSummary(
    card: CreditCard,
    competenceMonth: string,
    referenceDate: string,
  ): InvoiceSummary {
    const stored = this.invoiceRepo.findByCardAndMonth(card.id, competenceMonth);
    const computed = computeInvoiceDates(competenceMonth, card.closing_day ?? 25, card.due_day ?? 5);
    const closingDate = stored?.closing_date ?? computed.closing_date;
    const dueDate = stored?.due_date ?? computed.due_date;
    const status = stored?.status ?? 'open';
    const totalCents = this.invoiceRepo.sumExpensesForInvoice(card.id, competenceMonth);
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

  listCards(referenceDate: string = new Date().toISOString().slice(0, 10)): CreditCardListResponse {
    const cards = this.cardRepo.findAll();

    const cardsWithSummary: CreditCardWithSummary[] = cards.map((card) => {
      const currentMonth =
        card.brand === 'vr'
          ? referenceDate.slice(0, 7)
          : resolveInvoiceMonthForExpense(referenceDate, card.closing_day ?? 25);
      const currentInvoice = this.buildInvoiceSummary(card, currentMonth, referenceDate);
      const usedLimitCents =
        card.brand === 'vr'
          ? this.invoiceRepo.sumExpensesForInvoice(card.id, currentMonth)
          : this.invoiceRepo.sumPendingByCard(card.id);
      const availableLimitCents = Math.max(0, card.limit_cents - usedLimitCents);

      return {
        ...card,
        current_invoice: currentInvoice,
        used_limit_cents: usedLimitCents,
        available_limit_cents: availableLimitCents,
      };
    });

    const openInvoicesTotalCents = this.invoiceRepo.sumAllPendingCreditCardExpenses();

    return {
      cards: cardsWithSummary,
      open_invoices_total_cents: openInvoicesTotalCents,
    };
  }

  listAlerts(referenceDate: string = new Date().toISOString().slice(0, 10)): CreditCardAlert[] {
    const cards = this.cardRepo.findAll();
    const alerts: CreditCardAlert[] = [];

    for (const card of cards) {
      if (card.brand === 'vr') continue;
      const pendingMonths = this.invoiceRepo.listDistinctPendingMonthsByCard(card.id);
      for (const item of pendingMonths) {
        if (item.total_cents <= 0) continue;
        const summary = this.buildInvoiceSummary(card, item.invoice_month, referenceDate);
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

  private syncVrIncome(card: CreditCard): void {
    if (card.brand !== 'vr') {
      this.db.prepare('DELETE FROM income WHERE credit_card_id = ?').run(card.id);
      return;
    }

    const day = String(card.recharge_day ?? 1).padStart(2, '0');
    const yearMonth = new Date().toISOString().slice(0, 7);
    const receivedDate = `${yearMonth}-${day}`;
    const description = `Recarga VR - ${card.name}`;

    const existing = this.db
      .prepare('SELECT id FROM income WHERE credit_card_id = ?')
      .get(card.id) as { id: string } | undefined;

    if (existing) {
      this.db
        .prepare(
          `UPDATE income
           SET description = ?, amount_cents = ?, received_date = ?, recurrence = 'monthly', updated_at = datetime('now')
           WHERE id = ?`,
        )
        .run(description, card.limit_cents, receivedDate, existing.id);
      return;
    }

    const category = this.db
      .prepare("SELECT id FROM financial_categories WHERE category_type = 'income' LIMIT 1")
      .get() as { id: string } | undefined;

    if (!category) return;

    const id = crypto.randomUUID();
    this.db
      .prepare(
        `INSERT INTO income (id, category_id, description, amount_cents, received_date, recurrence, credit_card_id)
         VALUES (?, ?, ?, ?, ?, 'monthly', ?)`,
      )
      .run(id, category.id, description, card.limit_cents, receivedDate, card.id);
  }

  createCard(dto: CreateCreditCardDTO): CreditCard {
    const created = this.cardRepo.create(dto);
    this.syncVrIncome(created);
    return created;
  }

  updateCard(id: string, dto: UpdateCreditCardDTO): CreditCard {
    this.assertCardExists(id);
    const updated = this.cardRepo.update(id, dto);
    if (!updated) {
      throw AppError.notFound('Cartão de crédito não encontrado', 'CREDIT_CARD_NOT_FOUND');
    }
    this.syncVrIncome(updated);
    return updated;
  }

  deleteCard(id: string): void {
    this.assertCardExists(id);
    this.cardRepo.delete(id);
  }

  getInvoiceDetails(
    cardId: string,
    competenceMonth: string,
    referenceDate: string = new Date().toISOString().slice(0, 10),
  ): CreditCardInvoiceDetails {
    const card = this.assertCardExists(cardId);
    const invoice = this.buildInvoiceSummary(card, competenceMonth, referenceDate);
    const expenses = this.invoiceRepo.listExpensesForInvoice(cardId, competenceMonth);
    const usedLimitCents = this.invoiceRepo.sumPendingByCard(cardId);
    const availableLimitCents = Math.max(0, card.limit_cents - usedLimitCents);

    return {
      card,
      invoice,
      expenses,
      used_limit_cents: usedLimitCents,
      available_limit_cents: availableLimitCents,
    };
  }

  payInvoice(
    cardId: string,
    competenceMonth: string,
    options: { paid_date?: string; create_cash_transaction?: boolean } = {},
  ): CreditCardInvoiceDetails {
    const card = this.assertCardExists(cardId);
    const paidDate = options.paid_date ?? new Date().toISOString().slice(0, 10);
    const createCashTx = options.create_cash_transaction ?? true;

    runTransaction(() => {
      const totalCents = this.invoiceRepo.sumExpensesForInvoice(cardId, competenceMonth);
      const { closing_date, due_date } = computeInvoiceDates(
        competenceMonth,
        card.closing_day ?? 25,
        card.due_day ?? 5,
      );

      const invoice = this.invoiceRepo.upsert({
        credit_card_id: cardId,
        competence_month: competenceMonth,
        closing_date,
        due_date,
        status: 'paid',
        paid_at: paidDate,
        paid_amount_cents: totalCents,
      });

      this.invoiceRepo.updateExpensesPaymentStatus(cardId, competenceMonth, 'paid');

      // Remove eventual saída anterior dessa fatura e cria uma única saída consolidada
      this.cashTxRepo.deleteByReference('expense', invoice.id);
      if (createCashTx && totalCents > 0) {
        this.cashTxRepo.create({
          transaction_type: 'outflow',
          amount_cents: totalCents,
          transaction_date: paidDate,
          description: `Fatura ${card.name} (${formatInvoiceMonthLabel(competenceMonth)})`,
          reference_type: 'expense',
          reference_id: invoice.id,
        });
      }
    }, this.db);

    return this.getInvoiceDetails(cardId, competenceMonth);
  }

  reopenInvoice(cardId: string, competenceMonth: string): CreditCardInvoiceDetails {
    const card = this.assertCardExists(cardId);

    runTransaction(() => {
      const existing = this.invoiceRepo.findByCardAndMonth(cardId, competenceMonth);
      const { closing_date, due_date } = computeInvoiceDates(
        competenceMonth,
        card.closing_day ?? 25,
        card.due_day ?? 5,
      );

      if (existing) {
        this.cashTxRepo.deleteByReference('expense', existing.id);
      }

      this.invoiceRepo.upsert({
        credit_card_id: cardId,
        competence_month: competenceMonth,
        closing_date,
        due_date,
        status: 'open',
        paid_at: null,
        paid_amount_cents: null,
      });

      this.invoiceRepo.updateExpensesPaymentStatus(cardId, competenceMonth, 'pending');
    }, this.db);

    return this.getInvoiceDetails(cardId, competenceMonth);
  }

  getAnalytics(cardId: string, filter: CreditCardAnalyticsFilter): CreditCardAnalytics {
    this.assertCardExists(cardId);

    const { mode, year } = filter;
    const monthNum = mode === 'month' ? (filter.month ?? 1) : undefined;
    const targetMonth = monthNum ? `${year}-${pad2(monthNum)}` : null;

    const whereClause = targetMonth
      ? `e.credit_card_id = ? AND COALESCE(e.invoice_month, strftime('%Y-%m', e.expense_date)) = ?`
      : `e.credit_card_id = ? AND COALESCE(e.invoice_month, strftime('%Y-%m', e.expense_date)) LIKE ?`;
    const params = targetMonth ? [cardId, targetMonth] : [cardId, `${year}-%`];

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
        LEFT JOIN financial_categories c ON c.id = e.category_id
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
