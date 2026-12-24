import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { AppError } from '../../../core/errors/app-error.js';
import {
  calculateAvailableCash,
  calculateMonthlySummary,
} from '../../../core/financial-engine/cash-flow.js';
import type { AvailableCashResult, MonthlySummaryResult } from '../../../core/financial-engine/types.js';
import { getDatabase, runTransaction } from '../../../database/connection.js';
import { CreditCardRepository } from '../../credit-cards/repositories/credit-card.repository.js';
import { InvoiceRepository } from '../../credit-cards/repositories/invoice.repository.js';
import {
  addMonthsToYearMonth,
  clampDayInMonth,
  computeInvoiceDates,
  resolveInvoiceMonthForExpense,
  resolveInvoiceMonthsForFreeCash,
} from '../../credit-cards/services/credit-card.service.js';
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

  constructor(private readonly db: DatabaseSync = getDatabase()) {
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
  ensureRecurrencesForMonth(
    userId: string,
    year: number,
    month: number,
    referenceDate?: string,
  ): void {
    this.recurrenceMaterializer.ensureForMonth(userId, year, month, referenceDate);
  }

  private ensureRecurrencesForRange(
    userId: string,
    startDate?: string,
    endDate?: string,
    referenceDate?: string,
  ): void {
    this.recurrenceMaterializer.ensureForRange(userId, startDate, endDate, referenceDate);
  }

  private truncateRecurringRuleFromMonth(userId: string, ruleId: string, targetMonth: string): void {
    const prevMonth = addMonthsToYearMonth(targetMonth, -1);
    const [py, pm] = prevMonth.split('-').map(Number);
    const newEndDate = clampDayInMonth(py!, pm!, 31);
    const rule = this.recurringRuleRepo.findById(userId, ruleId);
    if (!rule) return;

    if (newEndDate < rule.start_date) {
      this.recurringRuleRepo.deleteById(userId, rule.id);
      return;
    }

    const effectiveEndDate =
      rule.end_date && rule.end_date < newEndDate ? rule.end_date : newEndDate;
    this.recurringRuleRepo.update(userId, rule.id, { end_date: effectiveEndDate });
  }

  private assertCategoryExists(
    userId: string,
    categoryId: string,
    expectedType?: CategoryType,
  ): FinancialCategory {
    const category = this.categoryRepo.findById(userId, categoryId);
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

  private countCategoryUsages(
    userId: string,
    categoryId: string,
    categoryType: CategoryType,
  ): number {
    const primaryTable = categoryType === 'expense' ? 'expenses' : 'income';
    const primaryRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM ${primaryTable} WHERE category_id = ? AND user_id = ?`)
      .get(categoryId, userId) as { cnt: number };
    const recurringRow = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM recurring_rules WHERE category_id = ? AND user_id = ?')
      .get(categoryId, userId) as { cnt: number };
    return (primaryRow?.cnt ?? 0) + (recurringRow?.cnt ?? 0);
  }

  listCategories(userId: string, type?: CategoryType): FinancialCategory[] {
    if (type) {
      return this.categoryRepo.findByType(userId, type);
    }
    return this.categoryRepo.findAll(userId);
  }

  createCategory(userId: string, dto: CreateCategoryDTO): FinancialCategory {
    return this.categoryRepo.create(userId, dto);
  }

  updateCategory(userId: string, id: string, dto: UpdateCategoryDTO): FinancialCategory {
    const existing = this.categoryRepo.findById(userId, id);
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
      if (this.countCategoryUsages(userId, id, existing.category_type) > 0) {
        throw AppError.conflict(
          'Não é possível alterar o tipo de uma categoria com lançamentos vinculados',
          'CATEGORY_IN_USE',
        );
      }
    }

    const updated = this.categoryRepo.update(userId, id, dto);
    if (!updated) {
      throw AppError.notFound('Categoria financeira não encontrada', 'CATEGORY_NOT_FOUND');
    }
    return updated;
  }

  deleteCategory(
    userId: string,
    id: string,
    options?: { reassign?: boolean },
  ): DeleteCategoryResult {
    const existing = this.categoryRepo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Categoria financeira não encontrada', 'CATEGORY_NOT_FOUND');
    }

    if (existing.fallback_key) {
      throw AppError.badRequest(
        'As categorias padrão "Outras Despesas" e "Outras Receitas" não podem ser excluídas, apenas renomeadas.',
        'DEFAULT_CATEGORY_PROTECTED',
      );
    }

    const fallbackCategory = this.categoryRepo.findFallbackByType(userId, existing.category_type);
    const linkedCount = this.countCategoryUsages(userId, id, existing.category_type);

    if (linkedCount > 0 && !fallbackCategory) {
      throw AppError.badRequest(
        'Categoria padrão de fallback não encontrada para reatribuição',
        'FALLBACK_CATEGORY_NOT_FOUND',
      );
    }

    if (linkedCount > 0 && !options?.reassign && fallbackCategory) {
      const defaultName =
        existing.category_type === 'expense' ? 'Outras Despesas' : 'Outras Receitas';
      throw AppError.conflict(
        'Categoria possui lançamentos vinculados',
        'CATEGORY_IN_USE',
        {
          linkedCount,
          fallbackCategoryId: fallbackCategory.id,
          fallbackCategoryName: fallbackCategory.name ?? defaultName,
        },
      );
    }

    runTransaction(() => {
      if (linkedCount > 0 && fallbackCategory) {
        const primaryTable = existing.category_type === 'expense' ? 'expenses' : 'income';
        this.db
          .prepare(
            `UPDATE ${primaryTable} SET category_id = ?, updated_at = datetime('now') WHERE category_id = ? AND user_id = ?`,
          )
          .run(fallbackCategory.id, id, userId);
        this.db
          .prepare(
            "UPDATE recurring_rules SET category_id = ?, updated_at = datetime('now') WHERE category_id = ? AND user_id = ?",
          )
          .run(fallbackCategory.id, id, userId);
      }
      this.categoryRepo.delete(userId, id);
    }, this.db);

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

  listIncomes(userId: string, filters: IncomeFilterOptions = {}): Income[] {
    this.ensureRecurrencesForRange(userId, filters.startDate, filters.endDate);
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

  createIncome(userId: string, dto: CreateIncomeDTO): Income {
    this.assertCategoryExists(userId, dto.category_id, 'income');

    return runTransaction(() => {
      const recurrence = dto.recurrence ?? 'none';
      let recurrenceRuleId: string | null = null;
      let occurrenceMonth: string | null = null;

      if (recurrence === 'monthly' || recurrence === 'yearly') {
        const dayOfMonth = Number(dto.received_date.slice(8, 10)) || 1;
        const rule = this.recurringRuleRepo.create(userId, {
          kind: 'income',
          description: dto.description,
          amount_cents: dto.amount_cents,
          category_id: dto.category_id,
          notes: dto.notes ?? null,
          frequency: recurrence,
          day_of_month: dayOfMonth,
          start_date: dto.received_date,
        });
        recurrenceRuleId = rule.id;
        occurrenceMonth = dto.received_date.slice(0, 7);
      }

      const income = this.incomeRepo.create(userId, {
        ...dto,
        recurrence_rule_id: recurrenceRuleId,
        occurrence_month: occurrenceMonth,
      });
      const today = new Date().toISOString().slice(0, 10);
      const isFutureRecurring = recurrence !== 'none' && income.received_date > today;
      if (!isFutureRecurring && !income.credit_card_id) {
        this.cashTransactionRepo.create(userId, {
          transaction_type: 'inflow',
          amount_cents: income.amount_cents,
          transaction_date: income.received_date,
          description: income.description,
          reference_type: 'income',
          reference_id: income.id,
        });
      }
      return income;
    }, this.db);
  }

  updateIncome(userId: string, id: string, dto: UpdateIncomeDTO): Income {
    const existing = this.incomeRepo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Rendimento não encontrado', 'INCOME_NOT_FOUND');
    }

    if (dto.category_id !== undefined) {
      this.assertCategoryExists(userId, dto.category_id, 'income');
    }

    return runTransaction(() => {
      const updated = this.incomeRepo.update(userId, id, dto);
      if (!updated) {
        throw AppError.notFound('Rendimento não encontrado', 'INCOME_NOT_FOUND');
      }

      this.cashTransactionRepo.deleteByReference(userId, 'income', id);
      const today = new Date().toISOString().slice(0, 10);
      const isFutureRecurring = updated.recurrence !== 'none' && updated.received_date > today;
      if (!isFutureRecurring && !updated.credit_card_id) {
        this.cashTransactionRepo.create(userId, {
          transaction_type: 'inflow',
          amount_cents: updated.amount_cents,
          transaction_date: updated.received_date,
          description: updated.description,
          reference_type: 'income',
          reference_id: updated.id,
        });
      }

      return updated;
    }, this.db);
  }

  deleteIncome(userId: string, id: string, scope: DeleteRecurrenceScope = 'single'): void {
    const existing = this.incomeRepo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Rendimento não encontrado', 'INCOME_NOT_FOUND');
    }

    runTransaction(() => {
      if (scope === 'all' && existing.recurrence_rule_id) {
        const occurrences = this.incomeRepo.findByRuleId(userId, existing.recurrence_rule_id);
        for (const occ of occurrences) {
          this.cashTransactionRepo.deleteByReference(userId, 'income', occ.id);
        }
        this.incomeRepo.deleteByRuleId(userId, existing.recurrence_rule_id);
        this.recurringRuleRepo.deleteById(userId, existing.recurrence_rule_id);
        return;
      }

      if (scope === 'future' && existing.recurrence_rule_id) {
        const targetMonth = existing.occurrence_month ?? existing.received_date.slice(0, 7);
        const occurrences = this.incomeRepo.findByRuleId(userId, existing.recurrence_rule_id);
        for (const occ of occurrences) {
          if (
            occ.id === existing.id ||
            (occ.occurrence_month !== null && occ.occurrence_month >= targetMonth)
          ) {
            this.cashTransactionRepo.deleteByReference(userId, 'income', occ.id);
            this.incomeRepo.delete(userId, occ.id);
          }
        }
        this.truncateRecurringRuleFromMonth(userId, existing.recurrence_rule_id, targetMonth);
        return;
      }

      if (existing.recurrence_rule_id && existing.occurrence_month) {
        this.recurringRuleRepo.addExclusion(
          userId,
          existing.recurrence_rule_id,
          existing.occurrence_month,
        );
      }
      this.cashTransactionRepo.deleteByReference(userId, 'income', id);
      this.incomeRepo.delete(userId, id);
    }, this.db);
  }

  // --- Expenses ---

  listExpenses(userId: string, filters: ExpenseFilterOptions = {}): Expense[] {
    this.ensureRecurrencesForRange(userId, filters.startDate, filters.endDate);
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

  createExpense(userId: string, dto: CreateExpenseDTO): Expense {
    this.assertCategoryExists(userId, dto.category_id, 'expense');

    if (dto.credit_card_id) {
      const card = this.creditCardRepo.findById(dto.credit_card_id, userId);
      if (!card) {
        throw AppError.notFound('Cartão de crédito não encontrado', 'CREDIT_CARD_NOT_FOUND');
      }

      const isVrCard = card.brand === 'vr';
      const baseInvoiceMonth = isVrCard
        ? dto.expense_date.slice(0, 7)
        : (dto.invoice_month ?? resolveInvoiceMonthForExpense(dto.expense_date, card.closing_day ?? 25));
      const installments = isVrCard ? 1 : Math.max(1, dto.installments ?? 1);

      return runTransaction(() => {
        const recurrence = dto.recurrence ?? 'none';

        const createRuleIfRecurring = (): { recurrence_rule_id: string | null; occurrence_month: string | null } => {
          if (recurrence !== 'monthly' && recurrence !== 'yearly') {
            return { recurrence_rule_id: null, occurrence_month: null };
          }
          const dayOfMonth = Number(dto.expense_date.slice(8, 10)) || 1;
          const rule = this.recurringRuleRepo.create(userId, {
            kind: 'expense',
            description: dto.description,
            amount_cents: dto.amount_cents,
            category_id: dto.category_id,
            notes: dto.notes ?? null,
            frequency: recurrence,
            day_of_month: dayOfMonth,
            start_date: dto.expense_date,
            credit_card_id: card.id,
          });
          return {
            recurrence_rule_id: rule.id,
            occurrence_month: dto.expense_date.slice(0, 7),
          };
        };

        if (isVrCard) {
          const { recurrence_rule_id, occurrence_month } = createRuleIfRecurring();
          const today = new Date().toISOString().slice(0, 10);
          const isFutureRecurring = recurrence !== 'none' && dto.expense_date > today;
          return this.expenseRepo.create(userId, {
            ...dto,
            payment_status: isFutureRecurring ? 'pending' : 'paid',
            invoice_month: baseInvoiceMonth,
            due_date: null,
            recurrence_rule_id,
            occurrence_month,
            installment_group_id: null,
            installment_number: null,
            installment_total: null,
          });
        }

        if (installments === 1) {
          const { recurrence_rule_id, occurrence_month } = createRuleIfRecurring();
          const { due_date } = computeInvoiceDates(baseInvoiceMonth, card.closing_day ?? 25, card.due_day ?? 5);
          return this.expenseRepo.create(userId, {
            ...dto,
            payment_status: 'pending',
            invoice_month: baseInvoiceMonth,
            due_date,
            recurrence_rule_id,
            occurrence_month,
            installment_group_id: null,
            installment_number: null,
            installment_total: null,
          });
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
          const { due_date } = computeInvoiceDates(invoiceMonth, card.closing_day ?? 25, card.due_day ?? 5);
          const shiftedYm = addMonthsToYearMonth(
            `${baseYear}-${String(baseMonth).padStart(2, '0')}`,
            i,
          );
          const [sy, sm] = shiftedYm.split('-').map(Number);
          const installmentDate = clampDayInMonth(sy ?? baseYear, sm ?? baseMonth, baseDay);
          const amountCents = i === 0 ? baseAmount + remainder : baseAmount;

          const created = this.expenseRepo.create(userId, {
            ...dto,
            amount_cents: amountCents,
            expense_date: installmentDate,
            payment_status: 'pending',
            invoice_month: invoiceMonth,
            due_date,
            installment_group_id: groupId,
            installment_number: i + 1,
            installment_total: installments,
          });
          if (i === 0) {
            firstExpense = created;
          }
        }

        if (!firstExpense) {
          throw new Error('Falha ao criar parcelas no cartão');
        }
        return firstExpense;
      }, this.db);
    }

    return runTransaction(() => {
      const recurrence = dto.recurrence ?? 'none';
      let recurrenceRuleId: string | null = null;
      let occurrenceMonth: string | null = null;

      if (recurrence === 'monthly' || recurrence === 'yearly') {
        const dayOfMonth = Number(dto.expense_date.slice(8, 10)) || 1;
        const rule = this.recurringRuleRepo.create(userId, {
          kind: 'expense',
          description: dto.description,
          amount_cents: dto.amount_cents,
          category_id: dto.category_id,
          notes: dto.notes ?? null,
          frequency: recurrence,
          day_of_month: dayOfMonth,
          start_date: dto.expense_date,
        });
        recurrenceRuleId = rule.id;
        occurrenceMonth = dto.expense_date.slice(0, 7);
      }

      const today = new Date().toISOString().slice(0, 10);
      const requestedStatus = dto.payment_status ?? 'paid';
      const isFutureRecurring = recurrence !== 'none' && dto.expense_date > today;
      const effectiveStatus = isFutureRecurring ? 'pending' : requestedStatus;

      const expense = this.expenseRepo.create(userId, {
        ...dto,
        payment_status: effectiveStatus,
        recurrence_rule_id: recurrenceRuleId,
        occurrence_month: occurrenceMonth,
      });
      if (expense.payment_status === 'paid') {
        this.cashTransactionRepo.create(userId, {
          transaction_type: 'outflow',
          amount_cents: expense.amount_cents,
          transaction_date: expense.expense_date,
          description: expense.description,
          reference_type: 'expense',
          reference_id: expense.id,
        });
      }
      return expense;
    }, this.db);
  }

  updateExpense(userId: string, id: string, dto: UpdateExpenseDTO): Expense {
    const existing = this.expenseRepo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Despesa não encontrada', 'EXPENSE_NOT_FOUND');
    }

    if (dto.category_id !== undefined) {
      this.assertCategoryExists(userId, dto.category_id, 'expense');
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
        const card = this.creditCardRepo.findById(existing.credit_card_id, userId);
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

    return runTransaction(() => {
      const updated = this.expenseRepo.update(userId, id, effectiveDto);
      if (!updated) {
        throw AppError.notFound('Despesa não encontrada', 'EXPENSE_NOT_FOUND');
      }

      // Remove lançamento anterior e recria apenas se estiver paga e não pertencer a cartão (RN-005)
      this.cashTransactionRepo.deleteByReference(userId, 'expense', id);
      if (updated.payment_status === 'paid' && !updated.credit_card_id) {
        this.cashTransactionRepo.create(userId, {
          transaction_type: 'outflow',
          amount_cents: updated.amount_cents,
          transaction_date: updated.expense_date,
          description: updated.description,
          reference_type: 'expense',
          reference_id: updated.id,
        });
      }

      return updated;
    }, this.db);
  }

  deleteExpense(userId: string, id: string, scope: DeleteRecurrenceScope = 'single'): void {
    const existing = this.expenseRepo.findById(userId, id);
    if (!existing) {
      throw AppError.notFound('Despesa não encontrada', 'EXPENSE_NOT_FOUND');
    }

    runTransaction(() => {
      if (scope === 'all' && existing.recurrence_rule_id) {
        const occurrences = this.expenseRepo.findByRuleId(userId, existing.recurrence_rule_id);
        for (const occ of occurrences) {
          this.cashTransactionRepo.deleteByReference(userId, 'expense', occ.id);
        }
        this.expenseRepo.deleteByRuleId(userId, existing.recurrence_rule_id);
        this.recurringRuleRepo.deleteById(userId, existing.recurrence_rule_id);
        return;
      }

      if (scope === 'future' && existing.recurrence_rule_id) {
        const targetMonth = existing.occurrence_month ?? existing.expense_date.slice(0, 7);
        const occurrences = this.expenseRepo.findByRuleId(userId, existing.recurrence_rule_id);
        for (const occ of occurrences) {
          if (
            occ.id === existing.id ||
            (occ.occurrence_month !== null && occ.occurrence_month >= targetMonth)
          ) {
            this.cashTransactionRepo.deleteByReference(userId, 'expense', occ.id);
            this.expenseRepo.delete(userId, occ.id);
          }
        }
        this.truncateRecurringRuleFromMonth(userId, existing.recurrence_rule_id, targetMonth);
        return;
      }

      if (existing.recurrence_rule_id && existing.occurrence_month) {
        this.recurringRuleRepo.addExclusion(
          userId,
          existing.recurrence_rule_id,
          existing.occurrence_month,
        );
      }
      this.cashTransactionRepo.deleteByReference(userId, 'expense', id);
      this.expenseRepo.delete(userId, id);
    }, this.db);
  }

  // --- Cash Transactions ---

  listTransactions(userId: string, filters: CashTransactionFilterOptions = {}): CashTransaction[] {
    this.ensureRecurrencesForRange(userId, filters.startDate, filters.endDate);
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

  getSummary(
    userId: string,
    year?: number,
    month?: number,
    referenceDate?: string,
  ): FinanceSummaryResponse;
  /** @deprecated Legacy overload until DashboardService migrates to userId in Task 5 */
  getSummary(year?: number, month?: number, referenceDate?: string): FinanceSummaryResponse;
  getSummary(
    arg1?: string | number,
    arg2?: number,
    arg3?: number | string,
    arg4?: string,
  ): FinanceSummaryResponse {
    const hasUserId = typeof arg1 === 'string';
    const userId = hasUserId ? arg1 : undefined;
    const year = hasUserId ? arg2 : arg1;
    const month = hasUserId ? (arg3 as number | undefined) : arg2;
    const referenceDate =
      (hasUserId ? arg4 : (arg3 as string | undefined)) ?? new Date().toISOString().slice(0, 10);

    const now = new Date();
    const targetYear = year ?? now.getUTCFullYear();
    const targetMonth = month ?? now.getUTCMonth() + 1;

    if (userId) {
      this.ensureRecurrencesForMonth(userId, targetYear, targetMonth, referenceDate);
    } else {
      this.recurrenceMaterializer.ensureForMonth(targetYear, targetMonth, referenceDate);
    }

    const userCards = userId ? this.creditCardRepo.findAll(userId) : null;
    const vrCardIds = userCards
      ? new Set(userCards.filter((card) => card.brand === 'vr').map((card) => card.id))
      : this.creditCardRepo.findVrCardIds(userId);
    const isVrIncome = (inc: Income): boolean =>
      Boolean(inc.credit_card_id && vrCardIds.has(inc.credit_card_id));
    const isVrExpense = (exp: Expense): boolean =>
      Boolean(exp.credit_card_id && vrCardIds.has(exp.credit_card_id));

    const allIncomes = userId ? this.incomeRepo.findAll(userId) : this.incomeRepo.findAll();
    const allExpenses = userId ? this.expenseRepo.findAll(userId) : this.expenseRepo.findAll();
    const paidExpenses = allExpenses.filter(
      (exp) => exp.payment_status === 'paid' && !isVrExpense(exp),
    );
    const deposits = userId
      ? this.cashTransactionRepo.findByPeriod(userId, undefined, undefined, 'investment_deposit')
      : this.cashTransactionRepo.findByPeriod(undefined, undefined, 'investment_deposit');
    const withdrawals = userId
      ? this.cashTransactionRepo.findByPeriod(userId, undefined, undefined, 'investment_withdrawal')
      : this.cashTransactionRepo.findByPeriod(undefined, undefined, 'investment_withdrawal');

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

    if (userId && userCards) {
      const eligibleMonthsToEnsure = new Set<string>();
      const eligibleMonthsByCard = new Map<string, string[]>();

      for (const card of userCards) {
        if (card.brand === 'vr') continue;
        const closingDay = card.closing_day ?? 25;
        const dueDay = card.due_day ?? 5;
        const baseWindow = resolveInvoiceMonthsForFreeCash(referenceDate, closingDay, dueDay);
        const storedCurrentInvoice = this.invoiceRepo.findByCardAndMonth(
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
        this.recurrenceMaterializer.ensureForInvoiceMonth(userId, ym, referenceDate);
      }

      for (const card of userCards) {
        if (card.brand === 'vr') continue;
        const eligibleMonths = eligibleMonthsByCard.get(card.id) ?? [];
        const pendingExpenses = this.invoiceRepo.listPendingByCardAndMonths(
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
    } else {
      openInvoicesTotalCents = this.invoiceRepo.sumAllPendingCreditCardExpenses(userId);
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

  getExpenseAnalytics(userId: string, filter: ExpenseAnalyticsFilter): ExpenseAnalyticsResponse {
    const { mode, year } = filter;
    const monthNum = mode === 'month' ? (filter.month ?? 1) : undefined;
    const targetMonth = monthNum ? `${year}-${String(monthNum).padStart(2, '0')}` : null;

    const whereClause = targetMonth
      ? `strftime('%Y-%m', e.expense_date) = ?`
      : `strftime('%Y-%m', e.expense_date) LIKE ?`;
    const param = targetMonth ?? `${year}-%`;

    const rows = this.db
      .prepare(
        `
        SELECT
          strftime('%Y-%m', e.expense_date) AS month,
          COALESCE(e.category_id, 'uncategorized') AS category_id,
          COALESCE(c.name, 'Sem categoria') AS category_name,
          c.color AS category_color,
          CAST(COALESCE(SUM(e.amount_cents), 0) AS INTEGER) AS total_cents
        FROM expenses e
        LEFT JOIN financial_categories c ON c.id = e.category_id AND c.user_id = e.user_id
        WHERE e.user_id = ? AND ${whereClause}
        GROUP BY
          month,
          COALESCE(e.category_id, 'uncategorized'),
          COALESCE(c.name, 'Sem categoria'),
          c.color
        ORDER BY month ASC, total_cents DESC
      `,
      )
      .all(userId, param) as Array<{
      month: string;
      category_id: string;
      category_name: string;
      category_color: string | null;
      total_cents: number;
    }>;

    const monthMap = new Map<string, ExpenseAnalyticsMonthlyPoint>();
    if (mode === 'year') {
      for (let m = 1; m <= 12; m += 1) {
        const ym = `${year}-${String(m).padStart(2, '0')}`;
        monthMap.set(ym, { month: ym, total_cents: 0, by_category: [] });
      }
    }

    const categoryTotals = new Map<
      string,
      { category_id: string; category_name: string; category_color: string | null; total_cents: number }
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
