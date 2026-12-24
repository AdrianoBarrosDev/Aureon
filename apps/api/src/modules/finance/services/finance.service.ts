import { randomUUID } from 'node:crypto';
import { AppError } from '../../../core/errors/app-error.js';
import {
  calculateAvailableCash,
  calculateMonthlySummary,
} from '../../../core/financial-engine/cash-flow.js';
import type {
  AvailableCashResult,
  MonthlySummaryResult,
} from '../../../core/financial-engine/types.js';
import { prisma, runTransaction, type DbClient } from '../../../database/prisma.js';
import { CreditCardRepository } from '../../credit-cards/repositories/credit-card.repository.js';
import { InvoiceRepository } from '../../credit-cards/repositories/invoice.repository.js';
import {
  addMonthsToYearMonth,
  clampDayInMonth,
  computeInvoiceDates,
  resolveInvoiceMonthForExpense,
  resolveInvoiceMonthsForFreeCash,
} from '../../credit-cards/utils/invoice-dates.js';
import {
  CashTransactionRepository,
  type CashTransactionFilterOptions,
} from '../repositories/cash-transaction.repository.js';
import {
  CategoryRepository,
  type CreateCategoryDTO,
  type UpdateCategoryDTO,
} from '../repositories/category.repository.js';
import {
  ExpenseRepository,
  type CreateExpenseDTO,
  type ExpenseFilterOptions,
  type UpdateExpenseDTO,
} from '../repositories/expense.repository.js';
import {
  IncomeRepository,
  type CreateIncomeDTO,
  type IncomeFilterOptions,
  type UpdateIncomeDTO,
} from '../repositories/income.repository.js';
import { RecurringRuleRepository } from '../repositories/recurring-rule.repository.js';
import { RecurrenceMaterializer } from './recurrence-materializer.js';
import type {
  CashTransaction,
  CategoryType,
  DeleteRecurrenceScope,
  Expense,
  FinancialCategory,
  Income,
} from '../types/index.js';

export interface MonthlyChartPoint {
  month: string; // YYYY-MM
  label: string; // MMM/YY
  year: number;
  monthNumber: number;
  total_incomes_cents: number;
  total_expenses_paid_cents: number;
}

export interface OpenInvoiceExpenseItem {
  id: string;
  description: string;
  amount_cents: number;
  expense_date: string;
  invoice_month: string | null;
  installment_number: number | null;
  installment_total: number | null;
}

export interface OpenInvoiceCardBreakdown {
  credit_card_id: string;
  card_name: string;
  last_four: string;
  total_cents: number;
  expenses: OpenInvoiceExpenseItem[];
}

export interface FinanceSummaryResponse {
  available_cash: AvailableCashResult;
  monthly_summary: MonthlySummaryResult;
  last_6_months: MonthlyChartPoint[];
  open_invoices_total_cents: number;
  open_invoices_breakdown: OpenInvoiceCardBreakdown[];
  monthly_account_expenses_cents: number;
  monthly_card_expenses_cents: number;
}

export interface ExpenseAnalyticsFilter {
  mode: 'month' | 'year';
  year: number;
  month?: number;
}

export interface ExpenseAnalyticsBreakdown {
  category_id: string;
  category_name: string;
  category_color: string | null;
  total_cents: number;
}

export interface ExpenseAnalyticsMonthlyPoint {
  month: string;
  total_cents: number;
  by_category: ExpenseAnalyticsBreakdown[];
}

export interface ExpenseAnalyticsCategoryPoint {
  category_id: string;
  category_name: string;
  category_color: string | null;
  total_cents: number;
  percentage: number;
}

export interface ExpenseAnalyticsResponse {
  mode: 'month' | 'year';
  year: number;
  month?: number;
  monthly_spending: ExpenseAnalyticsMonthlyPoint[];
  category_spending: ExpenseAnalyticsCategoryPoint[];
}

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

export interface DeleteCategoryResult {
  deleted: true;
  reassignedCount?: number;
  fallbackCategoryId?: string;
}

export class FinanceService {
  private readonly categoryRepo: CategoryRepository;
  private readonly incomeRepo: IncomeRepository;
  private readonly expenseRepo: ExpenseRepository;
  private readonly cashTransactionRepo: CashTransactionRepository;
  private readonly creditCardRepo: CreditCardRepository;
  private readonly invoiceRepo: InvoiceRepository;
  private readonly recurringRuleRepo: RecurringRuleRepository;
  private readonly recurrenceMaterializer: RecurrenceMaterializer;

  constructor(private readonly db: DbClient = prisma) {
    this.categoryRepo = new CategoryRepository(db);
    this.incomeRepo = new IncomeRepository(db);
    this.expenseRepo = new ExpenseRepository(db);
    this.cashTransactionRepo = new CashTransactionRepository(db);
    this.creditCardRepo = new CreditCardRepository(db);
    this.invoiceRepo = new InvoiceRepository(db);
    this.recurringRuleRepo = new RecurringRuleRepository(db);
    this.recurrenceMaterializer = new RecurrenceMaterializer(db);
  }

  /**
   * Materializa sob demanda (lazy) apenas as ocorrências do mês solicitado
   * para regras de recorrência ativas, evitando linhas infinitas no banco.
   */
  async ensureRecurrencesForMonth(
    userId: string,
    year: number,
    month: number,
    referenceDate?: string,
  ): Promise<void> {
    await this.recurrenceMaterializer.ensureForMonth(userId, year, month, referenceDate);
  }

  private async ensureRecurrencesForRange(
    userId: string,
    startDate?: string,
    endDate?: string,
    referenceDate?: string,
  ): Promise<void> {
    await this.recurrenceMaterializer.ensureForRange(userId, startDate, endDate, referenceDate);
  }

  private async truncateRecurringRuleFromMonth(
    userId: string,
    ruleId: string,
    targetMonth: string,
    tx: DbClient,
  ): Promise<void> {
    const prevMonth = addMonthsToYearMonth(targetMonth, -1);
    const [py, pm] = prevMonth.split('-').map(Number);
    const newEndDate = clampDayInMonth(py!, pm!, 31);
    const rule = await this.recurringRuleRepo.findById(userId, ruleId, tx);
    if (!rule) return;

    if (newEndDate < rule.start_date) {
      await this.recurringRuleRepo.deleteById(userId, rule.id, tx);
      return;
    }

    const effectiveEndDate =
      rule.end_date && rule.end_date < newEndDate ? rule.end_date : newEndDate;
    await this.recurringRuleRepo.update(userId, rule.id, { end_date: effectiveEndDate }, tx);
  }

  private async assertCategoryExists(
    userId: string,
    categoryId: string,
    expectedType?: CategoryType,
  ): Promise<FinancialCategory> {
    const category = await this.categoryRepo.findById(userId, categoryId);
    if (!category) {
      throw AppError.notFound('Categoria financeira não encontrada', 'CATEGORY_NOT_FOUND');
    }
    if (expectedType && category.category_type !== expectedType) {
      throw AppError.badRequest(
        `Categoria "${category.name}" não é do tipo '${expectedType}'`,
        'INVALID_CATEGORY_TYPE',
      );
    }
    return category;
  }

  // --- Categories ---

  private async countCategoryUsages(
    userId: string,
    categoryId: string,
    categoryType: CategoryType,
  ): Promise<number> {
    const [primaryCount, recurringCount] = await Promise.all([
      categoryType === 'expense'
        ? this.db.expense.count({ where: { category_id: categoryId, user_id: userId } })
        : this.db.income.count({ where: { category_id: categoryId, user_id: userId } }),
      this.db.recurringRule.count({ where: { category_id: categoryId, user_id: userId } }),
    ]);
    return primaryCount + recurringCount;
  }

  async listCategories(userId: string, type?: CategoryType): Promise<FinancialCategory[]> {
    if (type) {
      return this.categoryRepo.findByType(userId, type);
    }
    return this.categoryRepo.findAll(userId);
  }

  async createCategory(userId: string, dto: CreateCategoryDTO): Promise<FinancialCategory> {
    return this.categoryRepo.create(userId, dto);
  }

  async updateCategory(
    userId: string,
    id: string,
    dto: UpdateCategoryDTO,
  ): Promise<FinancialCategory> {
    const existing = await this.categoryRepo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Categoria financeira não encontrada', 'CATEGORY_NOT_FOUND');
    }

    if (dto.category_type && dto.category_type !== existing.category_type) {
      if (existing.fallback_key) {
        throw AppError.badRequest(
          'Não é possível alterar o tipo de uma categoria padrão do sistema',
          'DEFAULT_CATEGORY_PROTECTED',
        );
      }
      if ((await this.countCategoryUsages(userId, id, existing.category_type)) > 0) {
        throw AppError.conflict(
          'Não é possível alterar o tipo de uma categoria com lançamentos vinculados',
          'CATEGORY_IN_USE',
        );
      }
    }

    const updated = await this.categoryRepo.update(userId, id, dto);
    if (!updated) {
      throw AppError.notFound('Categoria financeira não encontrada', 'CATEGORY_NOT_FOUND');
    }
    return updated;
  }

  async deleteCategory(
    userId: string,
    id: string,
    options?: { reassign?: boolean },
  ): Promise<DeleteCategoryResult> {
    const existing = await this.categoryRepo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Categoria financeira não encontrada', 'CATEGORY_NOT_FOUND');
    }

    if (existing.fallback_key) {
      throw AppError.badRequest(
        'As categorias padrão "Outras Despesas" e "Outras Receitas" não podem ser excluídas, apenas renomeadas.',
        'DEFAULT_CATEGORY_PROTECTED',
      );
    }

    const [fallbackCategory, linkedCount] = await Promise.all([
      this.categoryRepo.findFallbackByType(userId, existing.category_type),
      this.countCategoryUsages(userId, id, existing.category_type),
    ]);

    if (linkedCount > 0 && !fallbackCategory) {
      throw AppError.badRequest(
        'Categoria padrão de fallback não encontrada para reatribuição',
        'FALLBACK_CATEGORY_NOT_FOUND',
      );
    }

    if (linkedCount > 0 && !options?.reassign && fallbackCategory) {
      const defaultName =
        existing.category_type === 'expense' ? 'Outras Despesas' : 'Outras Receitas';
      throw AppError.conflict('Categoria possui lançamentos vinculados', 'CATEGORY_IN_USE', {
        linkedCount,
        fallbackCategoryId: fallbackCategory.id,
        fallbackCategoryName: fallbackCategory.name ?? defaultName,
      });
    }

    await runTransaction(async (tx) => {
      if (linkedCount > 0 && fallbackCategory) {
        if (existing.category_type === 'expense') {
          await tx.expense.updateMany({
            where: { category_id: id, user_id: userId },
            data: { category_id: fallbackCategory.id },
          });
        } else {
          await tx.income.updateMany({
            where: { category_id: id, user_id: userId },
            data: { category_id: fallbackCategory.id },
          });
        }
        await tx.recurringRule.updateMany({
          where: { category_id: id, user_id: userId },
          data: { category_id: fallbackCategory.id },
        });
      }
      await this.categoryRepo.delete(userId, id, tx);
    });

    if (linkedCount > 0 && fallbackCategory) {
      return {
        deleted: true,
        reassignedCount: linkedCount,
        fallbackCategoryId: fallbackCategory.id,
      };
    }

    return { deleted: true };
  }

  // --- Incomes ---

  async listIncomes(userId: string, filters: IncomeFilterOptions = {}): Promise<Income[]> {
    await this.ensureRecurrencesForRange(userId, filters.startDate, filters.endDate);
    if (!filters.startDate && !filters.endDate && !filters.categoryId) {
      return this.incomeRepo.findAll(userId);
    }
    return this.incomeRepo.findByPeriod(
      userId,
      filters.startDate,
      filters.endDate,
      filters.categoryId,
    );
  }

  async createIncome(userId: string, dto: CreateIncomeDTO): Promise<Income> {
    await this.assertCategoryExists(userId, dto.category_id, 'income');

    return runTransaction(async (tx) => {
      const recurrence = dto.recurrence ?? 'none';
      let recurrenceRuleId: string | null = null;
      let occurrenceMonth: string | null = null;

      if (recurrence === 'monthly' || recurrence === 'yearly') {
        const dayOfMonth = Number(dto.received_date.slice(8, 10)) || 1;
        const rule = await this.recurringRuleRepo.create(
          userId,
          {
            kind: 'income',
            description: dto.description,
            amount_cents: dto.amount_cents,
            category_id: dto.category_id,
            notes: dto.notes ?? null,
            frequency: recurrence,
            day_of_month: dayOfMonth,
            start_date: dto.received_date,
          },
          tx,
        );
        recurrenceRuleId = rule.id;
        occurrenceMonth = dto.received_date.slice(0, 7);
      }

      const income = await this.incomeRepo.create(
        userId,
        {
          ...dto,
          recurrence_rule_id: recurrenceRuleId,
          occurrence_month: occurrenceMonth,
        },
        tx,
      );
      const today = new Date().toISOString().slice(0, 10);
      const isFutureRecurring = recurrence !== 'none' && income.received_date > today;
      if (!isFutureRecurring && !income.credit_card_id) {
        await this.cashTransactionRepo.create(
          userId,
          {
            transaction_type: 'inflow',
            amount_cents: income.amount_cents,
            transaction_date: income.received_date,
            description: income.description,
            reference_type: 'income',
            reference_id: income.id,
          },
          tx,
        );
      }
      return income;
    });
  }

  async updateIncome(userId: string, id: string, dto: UpdateIncomeDTO): Promise<Income> {
    const existing = await this.incomeRepo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Rendimento não encontrado', 'INCOME_NOT_FOUND');
    }

    if (dto.category_id !== undefined) {
      await this.assertCategoryExists(userId, dto.category_id, 'income');
    }

    return runTransaction(async (tx) => {
      const updated = await this.incomeRepo.update(userId, id, dto, tx);
      if (!updated) {
        throw AppError.notFound('Rendimento não encontrado', 'INCOME_NOT_FOUND');
      }

      await this.cashTransactionRepo.deleteByReference(userId, 'income', id, tx);
      const today = new Date().toISOString().slice(0, 10);
      const isFutureRecurring = updated.recurrence !== 'none' && updated.received_date > today;
      if (!isFutureRecurring && !updated.credit_card_id) {
        await this.cashTransactionRepo.create(
          userId,
          {
            transaction_type: 'inflow',
            amount_cents: updated.amount_cents,
            transaction_date: updated.received_date,
            description: updated.description,
            reference_type: 'income',
            reference_id: updated.id,
          },
          tx,
        );
      }

      return updated;
    });
  }

  async deleteIncome(
    userId: string,
    id: string,
    scope: DeleteRecurrenceScope = 'single',
  ): Promise<void> {
    const existing = await this.incomeRepo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Rendimento não encontrado', 'INCOME_NOT_FOUND');
    }

    await runTransaction(async (tx) => {
      if (scope === 'all' && existing.recurrence_rule_id) {
        const occurrences = await this.incomeRepo.findByRuleId(
          userId,
          existing.recurrence_rule_id,
          tx,
        );
        for (const occ of occurrences) {
          await this.cashTransactionRepo.deleteByReference(userId, 'income', occ.id, tx);
        }
        await this.incomeRepo.deleteByRuleId(userId, existing.recurrence_rule_id, tx);
        await this.recurringRuleRepo.deleteById(userId, existing.recurrence_rule_id, tx);
        return;
      }

      if (scope === 'future' && existing.recurrence_rule_id) {
        const targetMonth = existing.occurrence_month ?? existing.received_date.slice(0, 7);
        const occurrences = await this.incomeRepo.findByRuleId(
          userId,
          existing.recurrence_rule_id,
          tx,
        );
        for (const occ of occurrences) {
          if (
            occ.id === existing.id ||
            (occ.occurrence_month !== null && occ.occurrence_month >= targetMonth)
          ) {
            await this.cashTransactionRepo.deleteByReference(userId, 'income', occ.id, tx);
            await this.incomeRepo.delete(userId, occ.id, tx);
          }
        }
        await this.truncateRecurringRuleFromMonth(
          userId,
          existing.recurrence_rule_id,
          targetMonth,
          tx,
        );
        return;
      }

      if (existing.recurrence_rule_id && existing.occurrence_month) {
        await this.recurringRuleRepo.addExclusion(
          userId,
          existing.recurrence_rule_id,
          existing.occurrence_month,
          tx,
        );
      }
      await this.cashTransactionRepo.deleteByReference(userId, 'income', id, tx);
      await this.incomeRepo.delete(userId, id, tx);
    });
  }

  // --- Expenses ---

  async listExpenses(userId: string, filters: ExpenseFilterOptions = {}): Promise<Expense[]> {
    await this.ensureRecurrencesForRange(userId, filters.startDate, filters.endDate);
    if (
      !filters.startDate &&
      !filters.endDate &&
      !filters.categoryId &&
      !filters.paymentStatus
    ) {
      return this.expenseRepo.findAll(userId);
    }
    return this.expenseRepo.findByPeriod(
      userId,
      filters.startDate,
      filters.endDate,
      filters.categoryId,
      filters.paymentStatus,
    );
  }

  async createExpense(userId: string, dto: CreateExpenseDTO): Promise<Expense> {
    await this.assertCategoryExists(userId, dto.category_id, 'expense');

    if (dto.credit_card_id) {
      const card = await this.creditCardRepo.findById(dto.credit_card_id, userId);
      if (!card) {
        throw AppError.notFound('Cartão de crédito não encontrado', 'CREDIT_CARD_NOT_FOUND');
      }

      const isVrCard = card.brand === 'vr';
      const baseInvoiceMonth = isVrCard
        ? dto.expense_date.slice(0, 7)
        : (dto.invoice_month ??
          resolveInvoiceMonthForExpense(dto.expense_date, card.closing_day ?? 25));
      const installments = isVrCard ? 1 : Math.max(1, dto.installments ?? 1);

      return runTransaction(async (tx) => {
        const recurrence = dto.recurrence ?? 'none';

        const createRuleIfRecurring = async (): Promise<{
          recurrence_rule_id: string | null;
          occurrence_month: string | null;
        }> => {
          if (recurrence !== 'monthly' && recurrence !== 'yearly') {
            return { recurrence_rule_id: null, occurrence_month: null };
          }
          const dayOfMonth = Number(dto.expense_date.slice(8, 10)) || 1;
          const rule = await this.recurringRuleRepo.create(
            userId,
            {
              kind: 'expense',
              description: dto.description,
              amount_cents: dto.amount_cents,
              category_id: dto.category_id,
              notes: dto.notes ?? null,
              frequency: recurrence,
              day_of_month: dayOfMonth,
              start_date: dto.expense_date,
              credit_card_id: card.id,
            },
            tx,
          );
          return {
            recurrence_rule_id: rule.id,
            occurrence_month: dto.expense_date.slice(0, 7),
          };
        };

        if (isVrCard) {
          const { recurrence_rule_id, occurrence_month } = await createRuleIfRecurring();
          const today = new Date().toISOString().slice(0, 10);
          const isFutureRecurring = recurrence !== 'none' && dto.expense_date > today;
          return this.expenseRepo.create(
            userId,
            {
              ...dto,
              payment_status: isFutureRecurring ? 'pending' : 'paid',
              invoice_month: baseInvoiceMonth,
              due_date: null,
              recurrence_rule_id,
              occurrence_month,
              installment_group_id: null,
              installment_number: null,
              installment_total: null,
            },
            tx,
          );
        }

        if (installments === 1) {
          const { recurrence_rule_id, occurrence_month } = await createRuleIfRecurring();
          const { due_date } = computeInvoiceDates(
            baseInvoiceMonth,
            card.closing_day ?? 25,
            card.due_day ?? 5,
          );
          return this.expenseRepo.create(
            userId,
            {
              ...dto,
              payment_status: 'pending',
              invoice_month: baseInvoiceMonth,
              due_date,
              recurrence_rule_id,
              occurrence_month,
              installment_group_id: null,
              installment_number: null,
              installment_total: null,
            },
            tx,
          );
        }

        const groupId = randomUUID();
        const baseAmount = Math.floor(dto.amount_cents / installments);
        const remainder = dto.amount_cents - baseAmount * installments;
        const baseYear = Number(dto.expense_date.slice(0, 4));
        const baseMonth = Number(dto.expense_date.slice(5, 7));
        const baseDay = Number(dto.expense_date.slice(8, 10));

        let firstExpense: Expense | null = null;
        for (let i = 0; i < installments; i++) {
          const invoiceMonth = addMonthsToYearMonth(baseInvoiceMonth, i);
          const { due_date } = computeInvoiceDates(
            invoiceMonth,
            card.closing_day ?? 25,
            card.due_day ?? 5,
          );
          const shiftedYm = addMonthsToYearMonth(
            `${baseYear}-${String(baseMonth).padStart(2, '0')}`,
            i,
          );
          const [sy, sm] = shiftedYm.split('-').map(Number);
          const installmentDate = clampDayInMonth(sy ?? baseYear, sm ?? baseMonth, baseDay);
          const amountCents = i === 0 ? baseAmount + remainder : baseAmount;

          const created = await this.expenseRepo.create(
            userId,
            {
              ...dto,
              amount_cents: amountCents,
              expense_date: installmentDate,
              payment_status: 'pending',
              invoice_month: invoiceMonth,
              due_date,
              installment_group_id: groupId,
              installment_number: i + 1,
              installment_total: installments,
            },
            tx,
          );
          if (i === 0) {
            firstExpense = created;
          }
        }

        if (!firstExpense) {
          throw new Error('Falha ao criar parcelas no cartão');
        }
        return firstExpense;
      });
    }

    return runTransaction(async (tx) => {
      const recurrence = dto.recurrence ?? 'none';
      let recurrenceRuleId: string | null = null;
      let occurrenceMonth: string | null = null;

      if (recurrence === 'monthly' || recurrence === 'yearly') {
        const dayOfMonth = Number(dto.expense_date.slice(8, 10)) || 1;
        const rule = await this.recurringRuleRepo.create(
          userId,
          {
            kind: 'expense',
            description: dto.description,
            amount_cents: dto.amount_cents,
            category_id: dto.category_id,
            notes: dto.notes ?? null,
            frequency: recurrence,
            day_of_month: dayOfMonth,
            start_date: dto.expense_date,
          },
          tx,
        );
        recurrenceRuleId = rule.id;
        occurrenceMonth = dto.expense_date.slice(0, 7);
      }

      const today = new Date().toISOString().slice(0, 10);
      const requestedStatus = dto.payment_status ?? 'paid';
      const isFutureRecurring = recurrence !== 'none' && dto.expense_date > today;
      const effectiveStatus = isFutureRecurring ? 'pending' : requestedStatus;

      const expense = await this.expenseRepo.create(
        userId,
        {
          ...dto,
          payment_status: effectiveStatus,
          recurrence_rule_id: recurrenceRuleId,
          occurrence_month: occurrenceMonth,
        },
        tx,
      );
      if (expense.payment_status === 'paid') {
        await this.cashTransactionRepo.create(
          userId,
          {
            transaction_type: 'outflow',
            amount_cents: expense.amount_cents,
            transaction_date: expense.expense_date,
            description: expense.description,
            reference_type: 'expense',
            reference_id: expense.id,
          },
          tx,
        );
      }
      return expense;
    });
  }

  async updateExpense(userId: string, id: string, dto: UpdateExpenseDTO): Promise<Expense> {
    const existing = await this.expenseRepo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Despesa não encontrada', 'EXPENSE_NOT_FOUND');
    }

    if (dto.category_id !== undefined) {
      await this.assertCategoryExists(userId, dto.category_id, 'expense');
    }

    let effectiveDto: UpdateExpenseDTO = dto;

    if (existing.credit_card_id) {
      if (dto.credit_card_id !== undefined && dto.credit_card_id !== existing.credit_card_id) {
        throw AppError.badRequest(
          'Não é possível alterar o cartão de uma despesa vinculada a um cartão',
          'CARD_CHANGE_NOT_ALLOWED',
        );
      }

      const dateChanged =
        dto.expense_date !== undefined && dto.expense_date !== existing.expense_date;
      if (dateChanged || dto.invoice_month !== undefined) {
        const card = await this.creditCardRepo.findById(existing.credit_card_id, userId);
        if (card) {
          const effectiveDate = dto.expense_date ?? existing.expense_date;
          if (card.brand === 'vr') {
            effectiveDto = {
              ...dto,
              invoice_month: effectiveDate.slice(0, 7),
              due_date: null,
            };
          } else {
            const nextInvoiceMonth =
              dto.invoice_month ??
              resolveInvoiceMonthForExpense(effectiveDate, card.closing_day ?? 25);
            const { due_date } = computeInvoiceDates(
              nextInvoiceMonth,
              card.closing_day ?? 25,
              card.due_day ?? 5,
            );
            effectiveDto = {
              ...dto,
              invoice_month: nextInvoiceMonth,
              due_date,
            };
          }
        }
      }
    }

    return runTransaction(async (tx) => {
      const updated = await this.expenseRepo.update(userId, id, effectiveDto, tx);
      if (!updated) {
        throw AppError.notFound('Despesa não encontrada', 'EXPENSE_NOT_FOUND');
      }

      // Remove lançamento anterior e recria apenas se estiver paga e não pertencer a cartão (RN-005)
      await this.cashTransactionRepo.deleteByReference(userId, 'expense', id, tx);
      if (updated.payment_status === 'paid' && !updated.credit_card_id) {
        await this.cashTransactionRepo.create(
          userId,
          {
            transaction_type: 'outflow',
            amount_cents: updated.amount_cents,
            transaction_date: updated.expense_date,
            description: updated.description,
            reference_type: 'expense',
            reference_id: updated.id,
          },
          tx,
        );
      }

      return updated;
    });
  }

  async deleteExpense(
    userId: string,
    id: string,
    scope: DeleteRecurrenceScope = 'single',
  ): Promise<void> {
    const existing = await this.expenseRepo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Despesa não encontrada', 'EXPENSE_NOT_FOUND');
    }

    await runTransaction(async (tx) => {
      if (scope === 'all' && existing.recurrence_rule_id) {
        const occurrences = await this.expenseRepo.findByRuleId(
          userId,
          existing.recurrence_rule_id,
          tx,
        );
        for (const occ of occurrences) {
          await this.cashTransactionRepo.deleteByReference(userId, 'expense', occ.id, tx);
        }
        await this.expenseRepo.deleteByRuleId(userId, existing.recurrence_rule_id, tx);
        await this.recurringRuleRepo.deleteById(userId, existing.recurrence_rule_id, tx);
        return;
      }

      if (scope === 'future' && existing.recurrence_rule_id) {
        const targetMonth = existing.occurrence_month ?? existing.expense_date.slice(0, 7);
        const occurrences = await this.expenseRepo.findByRuleId(
          userId,
          existing.recurrence_rule_id,
          tx,
        );
        for (const occ of occurrences) {
          if (
            occ.id === existing.id ||
            (occ.occurrence_month !== null && occ.occurrence_month >= targetMonth)
          ) {
            await this.cashTransactionRepo.deleteByReference(userId, 'expense', occ.id, tx);
            await this.expenseRepo.delete(userId, occ.id, tx);
          }
        }
        await this.truncateRecurringRuleFromMonth(
          userId,
          existing.recurrence_rule_id,
          targetMonth,
          tx,
        );
        return;
      }

      if (existing.recurrence_rule_id && existing.occurrence_month) {
        await this.recurringRuleRepo.addExclusion(
          userId,
          existing.recurrence_rule_id,
          existing.occurrence_month,
          tx,
        );
      }
      await this.cashTransactionRepo.deleteByReference(userId, 'expense', id, tx);
      await this.expenseRepo.delete(userId, id, tx);
    });
  }

  // --- Cash Transactions ---

  async listTransactions(
    userId: string,
    filters: CashTransactionFilterOptions = {},
  ): Promise<CashTransaction[]> {
    await this.ensureRecurrencesForRange(userId, filters.startDate, filters.endDate);
    if (!filters.startDate && !filters.endDate && !filters.transactionType) {
      return this.cashTransactionRepo.findAll(userId);
    }
    return this.cashTransactionRepo.findByPeriod(
      userId,
      filters.startDate,
      filters.endDate,
      filters.transactionType,
    );
  }

  // --- Summary ---

  async getSummary(
    userId: string,
    year?: number,
    month?: number,
    referenceDate: string = new Date().toISOString().slice(0, 10),
  ): Promise<FinanceSummaryResponse> {
    const now = new Date();
    const targetYear = year ?? now.getUTCFullYear();
    const targetMonth = month ?? now.getUTCMonth() + 1;

    await this.ensureRecurrencesForMonth(userId, targetYear, targetMonth, referenceDate);

    const [userCards, allIncomes, allExpenses, deposits, withdrawals] = await Promise.all([
      this.creditCardRepo.findAll(userId),
      this.incomeRepo.findAll(userId),
      this.expenseRepo.findAll(userId),
      this.cashTransactionRepo.findByPeriod(userId, undefined, undefined, 'investment_deposit'),
      this.cashTransactionRepo.findByPeriod(userId, undefined, undefined, 'investment_withdrawal'),
    ]);

    const vrCardIds = new Set(userCards.filter((card) => card.brand === 'vr').map((card) => card.id));
    const isVrIncome = (inc: Income): boolean =>
      Boolean(inc.credit_card_id && vrCardIds.has(inc.credit_card_id));
    const isVrExpense = (exp: Expense): boolean =>
      Boolean(exp.credit_card_id && vrCardIds.has(exp.credit_card_id));

    const paidExpenses = allExpenses.filter(
      (exp) => exp.payment_status === 'paid' && !isVrExpense(exp),
    );

    const effectiveIncomes = allIncomes.filter(
      (inc) => inc.received_date <= referenceDate && !isVrIncome(inc),
    );
    const effectivePaidExpenses = paidExpenses.filter((exp) => exp.expense_date <= referenceDate);
    const effectiveDeposits = deposits.filter((tx) => tx.transaction_date <= referenceDate);
    const effectiveWithdrawals = withdrawals.filter((tx) => tx.transaction_date <= referenceDate);

    const availableCash = calculateAvailableCash(
      effectiveIncomes,
      effectivePaidExpenses,
      effectiveDeposits,
      effectiveWithdrawals,
    );
    const monthlySummary = calculateMonthlySummary(
      allIncomes,
      allExpenses,
      {
        year: targetYear,
        month: targetMonth,
      },
      referenceDate,
    );

    const last6Months: MonthlyChartPoint[] = [];
    for (let offset = 5; offset >= 0; offset--) {
      const date = new Date(Date.UTC(targetYear, targetMonth - 1 - offset, 1));
      const y = date.getUTCFullYear();
      const m = date.getUTCMonth() + 1;
      const summary = calculateMonthlySummary(
        allIncomes,
        allExpenses,
        { year: y, month: m },
        referenceDate,
      );
      const monthPadded = String(m).padStart(2, '0');
      const shortYear = String(y).slice(-2);
      last6Months.push({
        month: `${y}-${monthPadded}`,
        label: `${MONTH_ABBR_PT[m - 1]}/${shortYear}`,
        year: y,
        monthNumber: m,
        total_incomes_cents: summary.total_incomes_cents,
        total_expenses_paid_cents: summary.total_expenses_paid_cents,
      });
    }

    const targetPrefix = `${targetYear}-${String(targetMonth).padStart(2, '0')}`;
    let monthlyAccountExpensesCents = 0;
    let monthlyCardExpensesCents = 0;
    for (const exp of allExpenses) {
      if (!exp.expense_date.startsWith(targetPrefix)) continue;
      if (exp.credit_card_id) {
        monthlyCardExpensesCents += exp.amount_cents;
      } else {
        monthlyAccountExpensesCents += exp.amount_cents;
      }
    }

    const openInvoicesBreakdown: OpenInvoiceCardBreakdown[] = [];
    let openInvoicesTotalCents = 0;

    const eligibleMonthsToEnsure = new Set<string>();
    const eligibleMonthsByCard = new Map<string, string[]>();

    for (const card of userCards) {
      if (card.brand === 'vr') continue;
      const closingDay = card.closing_day ?? 25;
      const dueDay = card.due_day ?? 5;
      const baseWindow = resolveInvoiceMonthsForFreeCash(referenceDate, closingDay, dueDay);
      const storedCurrentInvoice = await this.invoiceRepo.findByCardAndMonth(
        card.id,
        baseWindow.currentInvoiceMonth,
        userId,
      );
      const window = storedCurrentInvoice?.due_date
        ? resolveInvoiceMonthsForFreeCash(
            referenceDate,
            closingDay,
            dueDay,
            storedCurrentInvoice.due_date,
          )
        : baseWindow;

      eligibleMonthsByCard.set(card.id, window.eligibleMonths);
      for (const ym of window.eligibleMonths) {
        eligibleMonthsToEnsure.add(ym);
      }
    }

    for (const ym of eligibleMonthsToEnsure) {
      await this.recurrenceMaterializer.ensureForInvoiceMonth(userId, ym, referenceDate);
    }

    for (const card of userCards) {
      if (card.brand === 'vr') continue;
      const eligibleMonths = eligibleMonthsByCard.get(card.id) ?? [];
      const pendingExpenses = await this.invoiceRepo.listPendingByCardAndMonths(
        userId,
        card.id,
        eligibleMonths,
      );
      if (pendingExpenses.length === 0) continue;

      const cardTotalCents = pendingExpenses.reduce((sum, exp) => sum + exp.amount_cents, 0);
      if (cardTotalCents <= 0) continue;

      openInvoicesTotalCents += cardTotalCents;
      openInvoicesBreakdown.push({
        credit_card_id: card.id,
        card_name: card.name,
        last_four: card.last_four,
        total_cents: cardTotalCents,
        expenses: pendingExpenses.map((exp) => ({
          id: exp.id,
          description: exp.description,
          amount_cents: exp.amount_cents,
          expense_date: exp.expense_date,
          invoice_month: exp.invoice_month,
          installment_number: exp.installment_number,
          installment_total: exp.installment_total,
        })),
      });
    }

    return {
      available_cash: availableCash,
      monthly_summary: monthlySummary,
      last_6_months: last6Months,
      open_invoices_total_cents: openInvoicesTotalCents,
      open_invoices_breakdown: openInvoicesBreakdown,
      monthly_account_expenses_cents: monthlyAccountExpensesCents,
      monthly_card_expenses_cents: monthlyCardExpensesCents,
    };
  }

  async getExpenseAnalytics(
    userId: string,
    filter: ExpenseAnalyticsFilter,
  ): Promise<ExpenseAnalyticsResponse> {
    const { mode, year } = filter;
    const monthNum = mode === 'month' ? (filter.month ?? 1) : undefined;
    const targetMonth = monthNum ? `${year}-${String(monthNum).padStart(2, '0')}` : null;

    type AnalyticsRow = {
      month: string;
      category_id: string;
      category_name: string;
      category_color: string | null;
      total_cents: bigint | number;
    };

    const rows = targetMonth
      ? await this.db.$queryRaw<AnalyticsRow[]>`
          SELECT
            SUBSTRING(e.expense_date, 1, 7) AS month,
            COALESCE(e.category_id, 'uncategorized') AS category_id,
            COALESCE(c.name, 'Sem categoria') AS category_name,
            c.color AS category_color,
            COALESCE(SUM(e.amount_cents), 0) AS total_cents
          FROM "expenses" e
          LEFT JOIN "financial_categories" c ON c.id = e.category_id AND c.user_id = e.user_id
          WHERE e.user_id = ${userId} AND SUBSTRING(e.expense_date, 1, 7) = ${targetMonth}
          GROUP BY
            SUBSTRING(e.expense_date, 1, 7),
            COALESCE(e.category_id, 'uncategorized'),
            COALESCE(c.name, 'Sem categoria'),
            c.color
          ORDER BY month ASC, total_cents DESC
        `
      : await this.db.$queryRaw<AnalyticsRow[]>`
          SELECT
            SUBSTRING(e.expense_date, 1, 7) AS month,
            COALESCE(e.category_id, 'uncategorized') AS category_id,
            COALESCE(c.name, 'Sem categoria') AS category_name,
            c.color AS category_color,
            COALESCE(SUM(e.amount_cents), 0) AS total_cents
          FROM "expenses" e
          LEFT JOIN "financial_categories" c ON c.id = e.category_id AND c.user_id = e.user_id
          WHERE e.user_id = ${userId} AND SUBSTRING(e.expense_date, 1, 7) LIKE ${`${year}-%`}
          GROUP BY
            SUBSTRING(e.expense_date, 1, 7),
            COALESCE(e.category_id, 'uncategorized'),
            COALESCE(c.name, 'Sem categoria'),
            c.color
          ORDER BY month ASC, total_cents DESC
        `;

    const monthMap = new Map<string, ExpenseAnalyticsMonthlyPoint>();
    if (mode === 'year') {
      for (let m = 1; m <= 12; m += 1) {
        const ym = `${year}-${String(m).padStart(2, '0')}`;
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

    for (const row of rows) {
      const amount = Number(row.total_cents);
      let point = monthMap.get(row.month);
      if (!point) {
        point = { month: row.month, total_cents: 0, by_category: [] };
        monthMap.set(row.month, point);
      }

      point.by_category.push({
        category_id: row.category_id,
        category_name: row.category_name,
        category_color: row.category_color,
        total_cents: amount,
      });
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
