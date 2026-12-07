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

export interface FinanceSummaryResponse {
  available_cash: AvailableCashResult;
  monthly_summary: MonthlySummaryResult;
  last_6_months: MonthlyChartPoint[];
  open_invoices_total_cents: number;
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

const PROTECTED_FALLBACK_CATEGORY_IDS: Record<CategoryType, string> = {
  expense: 'cat_exp_other',
  income: 'cat_inc_other',
};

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

  constructor(private readonly db: DatabaseSync = getDatabase()) {
    this.categoryRepo = new CategoryRepository(db);
    this.incomeRepo = new IncomeRepository(db);
    this.expenseRepo = new ExpenseRepository(db);
    this.cashTransactionRepo = new CashTransactionRepository(db);
    this.creditCardRepo = new CreditCardRepository(db);
    this.invoiceRepo = new InvoiceRepository(db);
    this.recurringRuleRepo = new RecurringRuleRepository(db);
  }

  /**
   * Materializa sob demanda (lazy) apenas as ocorrências do mês solicitado
   * para regras de recorrência ativas, evitando linhas infinitas no banco.
   */
  ensureRecurrencesForMonth(year: number, month: number): void {
    const monthPadded = String(month).padStart(2, '0');
    const occurrenceMonth = `${year}-${monthPadded}`;
    const startOfMonth = `${occurrenceMonth}-01`;
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const endOfMonth = `${occurrenceMonth}-${String(lastDay).padStart(2, '0')}`;

    const activeRules = this.recurringRuleRepo.findActiveUpToDate(endOfMonth, startOfMonth);
    if (activeRules.length === 0) return;

    const excludedRuleIds = this.recurringRuleRepo.findExcludedRuleIdsForMonth(occurrenceMonth);
    const existingIncomeRuleIds = this.incomeRepo.findExistingRuleIdsForMonth(occurrenceMonth);
    const existingExpenseRuleIds = this.expenseRepo.findExistingRuleIdsForMonth(occurrenceMonth);

    runTransaction(() => {
      for (const rule of activeRules) {
        if (excludedRuleIds.has(rule.id)) continue;

        const ruleStartMonth = rule.start_date.slice(0, 7);
        if (occurrenceMonth < ruleStartMonth) continue;

        if (rule.frequency === 'yearly') {
          const ruleMonth = Number(rule.start_date.slice(5, 7));
          if (ruleMonth !== month) continue;
        }

        const occurrenceDate = clampDayInMonth(year, month, rule.day_of_month);
        if (occurrenceDate < rule.start_date) continue;
        if (rule.end_date && occurrenceDate > rule.end_date) continue;

        if (rule.kind === 'income') {
          if (existingIncomeRuleIds.has(rule.id)) continue;
          const created = this.incomeRepo.create({
            category_id: rule.category_id,
            description: rule.description,
            amount_cents: rule.amount_cents,
            received_date: occurrenceDate,
            recurrence: rule.frequency,
            recurrence_rule_id: rule.id,
            occurrence_month: occurrenceMonth,
            notes: rule.notes,
          });
          this.cashTransactionRepo.create({
            transaction_type: 'inflow',
            amount_cents: created.amount_cents,
            transaction_date: created.received_date,
            description: created.description,
            reference_type: 'income',
            reference_id: created.id,
          });
        } else {
          if (existingExpenseRuleIds.has(rule.id)) continue;
          const created = this.expenseRepo.create({
            category_id: rule.category_id,
            description: rule.description,
            amount_cents: rule.amount_cents,
            expense_date: occurrenceDate,
            payment_status: 'paid',
            recurrence: rule.frequency,
            recurrence_rule_id: rule.id,
            occurrence_month: occurrenceMonth,
            notes: rule.notes,
          });
          this.cashTransactionRepo.create({
            transaction_type: 'outflow',
            amount_cents: created.amount_cents,
            transaction_date: created.expense_date,
            description: created.description,
            reference_type: 'expense',
            reference_id: created.id,
          });
        }
      }
    }, this.db);
  }

  private ensureRecurrencesForRange(startDate?: string, endDate?: string): void {
    if (!startDate && !endDate) {
      const now = new Date();
      this.ensureRecurrencesForMonth(now.getUTCFullYear(), now.getUTCMonth() + 1);
      return;
    }
    const start = startDate ?? endDate!;
    const end = endDate ?? startDate!;
    let curYear = Number(start.slice(0, 4));
    let curMonth = Number(start.slice(5, 7));
    const endYear = Number(end.slice(0, 4));
    const endMonth = Number(end.slice(5, 7));

    let guard = 0;
    while ((curYear < endYear || (curYear === endYear && curMonth <= endMonth)) && guard < 24) {
      this.ensureRecurrencesForMonth(curYear, curMonth);
      curMonth += 1;
      if (curMonth > 12) {
        curMonth = 1;
        curYear += 1;
      }
      guard += 1;
    }
  }

  private assertCategoryExists(categoryId: string, expectedType?: CategoryType): FinancialCategory {
    const category = this.categoryRepo.findById(categoryId);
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

  private countCategoryUsages(categoryId: string, categoryType: CategoryType): number {
    const primaryTable = categoryType === 'expense' ? 'expenses' : 'income';
    const primaryRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM ${primaryTable} WHERE category_id = ?`)
      .get(categoryId) as { cnt: number };
    const recurringRow = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM recurring_rules WHERE category_id = ?')
      .get(categoryId) as { cnt: number };
    return (primaryRow?.cnt ?? 0) + (recurringRow?.cnt ?? 0);
  }

  listCategories(type?: CategoryType): FinancialCategory[] {
    if (type) {
      return this.categoryRepo.findByType(type);
    }
    return this.categoryRepo.findAll();
  }

  createCategory(dto: CreateCategoryDTO): FinancialCategory {
    return this.categoryRepo.create(dto);
  }

  updateCategory(id: string, dto: UpdateCategoryDTO): FinancialCategory {
    const existing = this.categoryRepo.findById(id);
    if (!existing) {
      throw AppError.notFound('Categoria financeira não encontrada', 'CATEGORY_NOT_FOUND');
    }

    if (dto.category_type && dto.category_type !== existing.category_type) {
      if (id === PROTECTED_FALLBACK_CATEGORY_IDS.expense || id === PROTECTED_FALLBACK_CATEGORY_IDS.income) {
        throw AppError.badRequest(
          'Não é possível alterar o tipo de uma categoria padrão do sistema',
          'DEFAULT_CATEGORY_PROTECTED',
        );
      }
      if (this.countCategoryUsages(id, existing.category_type) > 0) {
        throw AppError.conflict(
          'Não é possível alterar o tipo de uma categoria com lançamentos vinculados',
          'CATEGORY_IN_USE',
        );
      }
    }

    const updated = this.categoryRepo.update(id, dto);
    if (!updated) {
      throw AppError.notFound('Categoria financeira não encontrada', 'CATEGORY_NOT_FOUND');
    }
    return updated;
  }

  deleteCategory(id: string, options?: { reassign?: boolean }): DeleteCategoryResult {
    const existing = this.categoryRepo.findById(id);
    if (!existing) {
      throw AppError.notFound('Categoria financeira não encontrada', 'CATEGORY_NOT_FOUND');
    }

    if (id === PROTECTED_FALLBACK_CATEGORY_IDS.expense || id === PROTECTED_FALLBACK_CATEGORY_IDS.income) {
      throw AppError.badRequest(
        'As categorias padrão "Outras Despesas" e "Outras Receitas" não podem ser excluídas, apenas renomeadas.',
        'DEFAULT_CATEGORY_PROTECTED',
      );
    }

    const fallbackId = PROTECTED_FALLBACK_CATEGORY_IDS[existing.category_type];
    const fallbackCategory = this.categoryRepo.findById(fallbackId);
    const linkedCount = this.countCategoryUsages(id, existing.category_type);

    if (linkedCount > 0 && !options?.reassign) {
      const defaultName = existing.category_type === 'expense' ? 'Outras Despesas' : 'Outras Receitas';
      throw AppError.conflict(
        'Categoria possui lançamentos vinculados',
        'CATEGORY_IN_USE',
        {
          linkedCount,
          fallbackCategoryId: fallbackId,
          fallbackCategoryName: fallbackCategory?.name ?? defaultName,
        },
      );
    }

    runTransaction(() => {
      if (linkedCount > 0) {
        const primaryTable = existing.category_type === 'expense' ? 'expenses' : 'income';
        this.db
          .prepare(`UPDATE ${primaryTable} SET category_id = ?, updated_at = datetime('now') WHERE category_id = ?`)
          .run(fallbackId, id);
        this.db
          .prepare("UPDATE recurring_rules SET category_id = ?, updated_at = datetime('now') WHERE category_id = ?")
          .run(fallbackId, id);
      }
      this.categoryRepo.delete(id);
    }, this.db);

    if (linkedCount > 0) {
      return {
        deleted: true,
        reassignedCount: linkedCount,
        fallbackCategoryId: fallbackId,
      };
    }

    return { deleted: true };
  }

  // --- Incomes ---

  listIncomes(filters: IncomeFilterOptions = {}): Income[] {
    this.ensureRecurrencesForRange(filters.startDate, filters.endDate);
    if (!filters.startDate && !filters.endDate && !filters.categoryId) {
      return this.incomeRepo.findAll();
    }
    return this.incomeRepo.findByPeriod(filters.startDate, filters.endDate, filters.categoryId);
  }

  createIncome(dto: CreateIncomeDTO): Income {
    this.assertCategoryExists(dto.category_id, 'income');

    return runTransaction(() => {
      const recurrence = dto.recurrence ?? 'none';
      let recurrenceRuleId: string | null = null;
      let occurrenceMonth: string | null = null;

      if (recurrence === 'monthly' || recurrence === 'yearly') {
        const dayOfMonth = Number(dto.received_date.slice(8, 10)) || 1;
        const rule = this.recurringRuleRepo.create({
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

      const income = this.incomeRepo.create({
        ...dto,
        recurrence_rule_id: recurrenceRuleId,
        occurrence_month: occurrenceMonth,
      });
      this.cashTransactionRepo.create({
        transaction_type: 'inflow',
        amount_cents: income.amount_cents,
        transaction_date: income.received_date,
        description: income.description,
        reference_type: 'income',
        reference_id: income.id,
      });
      return income;
    }, this.db);
  }

  updateIncome(id: string, dto: UpdateIncomeDTO): Income {
    const existing = this.incomeRepo.findById(id);
    if (!existing) {
      throw AppError.notFound('Rendimento não encontrado', 'INCOME_NOT_FOUND');
    }

    if (dto.category_id !== undefined) {
      this.assertCategoryExists(dto.category_id, 'income');
    }

    return runTransaction(() => {
      const updated = this.incomeRepo.update(id, dto);
      if (!updated) {
        throw AppError.notFound('Rendimento não encontrado', 'INCOME_NOT_FOUND');
      }

      this.cashTransactionRepo.deleteByReference('income', id);
      this.cashTransactionRepo.create({
        transaction_type: 'inflow',
        amount_cents: updated.amount_cents,
        transaction_date: updated.received_date,
        description: updated.description,
        reference_type: 'income',
        reference_id: updated.id,
      });

      return updated;
    }, this.db);
  }

  deleteIncome(id: string, scope: DeleteRecurrenceScope = 'single'): void {
    const existing = this.incomeRepo.findById(id);
    if (!existing) {
      throw AppError.notFound('Rendimento não encontrado', 'INCOME_NOT_FOUND');
    }

    runTransaction(() => {
      if (scope === 'all' && existing.recurrence_rule_id) {
        const occurrences = this.incomeRepo.findByRuleId(existing.recurrence_rule_id);
        for (const occ of occurrences) {
          this.cashTransactionRepo.deleteByReference('income', occ.id);
        }
        this.incomeRepo.deleteByRuleId(existing.recurrence_rule_id);
        this.recurringRuleRepo.deleteById(existing.recurrence_rule_id);
        return;
      }

      if (existing.recurrence_rule_id && existing.occurrence_month) {
        this.recurringRuleRepo.addExclusion(existing.recurrence_rule_id, existing.occurrence_month);
      }
      this.cashTransactionRepo.deleteByReference('income', id);
      this.incomeRepo.delete(id);
    }, this.db);
  }

  // --- Expenses ---

  listExpenses(filters: ExpenseFilterOptions = {}): Expense[] {
    this.ensureRecurrencesForRange(filters.startDate, filters.endDate);
    if (
      !filters.startDate &&
      !filters.endDate &&
      !filters.categoryId &&
      !filters.paymentStatus
    ) {
      return this.expenseRepo.findAll();
    }
    return this.expenseRepo.findByPeriod(
      filters.startDate,
      filters.endDate,
      filters.categoryId,
      filters.paymentStatus,
    );
  }

  createExpense(dto: CreateExpenseDTO): Expense {
    this.assertCategoryExists(dto.category_id, 'expense');

    if (dto.credit_card_id) {
      const card = this.creditCardRepo.findById(dto.credit_card_id);
      if (!card) {
        throw AppError.notFound('Cartão de crédito não encontrado', 'CREDIT_CARD_NOT_FOUND');
      }

      const isVrCard = card.brand === 'vr';
      const baseInvoiceMonth = isVrCard
        ? dto.expense_date.slice(0, 7)
        : (dto.invoice_month ?? resolveInvoiceMonthForExpense(dto.expense_date, card.closing_day ?? 25));
      const installments = isVrCard ? 1 : Math.max(1, dto.installments ?? 1);

      return runTransaction(() => {
        if (isVrCard) {
          return this.expenseRepo.create({
            ...dto,
            payment_status: 'paid',
            invoice_month: baseInvoiceMonth,
            due_date: null,
            installment_group_id: null,
            installment_number: null,
            installment_total: null,
          });
        }

        if (installments === 1) {
          const { due_date } = computeInvoiceDates(baseInvoiceMonth, card.closing_day ?? 25, card.due_day ?? 5);
          return this.expenseRepo.create({
            ...dto,
            payment_status: 'pending',
            invoice_month: baseInvoiceMonth,
            due_date,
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

          const created = this.expenseRepo.create({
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
        const rule = this.recurringRuleRepo.create({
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

      const expense = this.expenseRepo.create({
        ...dto,
        recurrence_rule_id: recurrenceRuleId,
        occurrence_month: occurrenceMonth,
      });
      if (expense.payment_status === 'paid') {
        this.cashTransactionRepo.create({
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

  updateExpense(id: string, dto: UpdateExpenseDTO): Expense {
    const existing = this.expenseRepo.findById(id);
    if (!existing) {
      throw AppError.notFound('Despesa não encontrada', 'EXPENSE_NOT_FOUND');
    }

    if (dto.category_id !== undefined) {
      this.assertCategoryExists(dto.category_id, 'expense');
    }

    return runTransaction(() => {
      const updated = this.expenseRepo.update(id, dto);
      if (!updated) {
        throw AppError.notFound('Despesa não encontrada', 'EXPENSE_NOT_FOUND');
      }

      // Remove lançamento anterior e recria apenas se estiver paga e não pertencer a cartão (RN-005)
      this.cashTransactionRepo.deleteByReference('expense', id);
      if (updated.payment_status === 'paid' && !updated.credit_card_id) {
        this.cashTransactionRepo.create({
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

  deleteExpense(id: string, scope: DeleteRecurrenceScope = 'single'): void {
    const existing = this.expenseRepo.findById(id);
    if (!existing) {
      throw AppError.notFound('Despesa não encontrada', 'EXPENSE_NOT_FOUND');
    }

    runTransaction(() => {
      if (scope === 'all' && existing.recurrence_rule_id) {
        const occurrences = this.expenseRepo.findByRuleId(existing.recurrence_rule_id);
        for (const occ of occurrences) {
          this.cashTransactionRepo.deleteByReference('expense', occ.id);
        }
        this.expenseRepo.deleteByRuleId(existing.recurrence_rule_id);
        this.recurringRuleRepo.deleteById(existing.recurrence_rule_id);
        return;
      }

      if (existing.recurrence_rule_id && existing.occurrence_month) {
        this.recurringRuleRepo.addExclusion(existing.recurrence_rule_id, existing.occurrence_month);
      }
      this.cashTransactionRepo.deleteByReference('expense', id);
      this.expenseRepo.delete(id);
    }, this.db);
  }

  // --- Cash Transactions ---

  listTransactions(filters: CashTransactionFilterOptions = {}): CashTransaction[] {
    if (!filters.startDate && !filters.endDate && !filters.transactionType) {
      return this.cashTransactionRepo.findAll();
    }
    return this.cashTransactionRepo.findByPeriod(
      filters.startDate,
      filters.endDate,
      filters.transactionType,
    );
  }

  // --- Summary ---

  getSummary(
    year?: number,
    month?: number,
    referenceDate: string = new Date().toISOString().slice(0, 10),
  ): FinanceSummaryResponse {
    const now = new Date();
    const targetYear = year ?? now.getUTCFullYear();
    const targetMonth = month ?? now.getUTCMonth() + 1;

    this.ensureRecurrencesForMonth(targetYear, targetMonth);

    const allIncomes = this.incomeRepo.findAll();
    const allExpenses = this.expenseRepo.findAll();
    const paidExpenses = allExpenses.filter((exp) => exp.payment_status === 'paid');
    const deposits = this.cashTransactionRepo.findByPeriod(
      undefined,
      undefined,
      'investment_deposit',
    );
    const withdrawals = this.cashTransactionRepo.findByPeriod(
      undefined,
      undefined,
      'investment_withdrawal',
    );

    const effectiveIncomes = allIncomes.filter((inc) => inc.received_date <= referenceDate);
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

    const openInvoicesTotalCents = this.invoiceRepo.sumAllPendingCreditCardExpenses();

    return {
      available_cash: availableCash,
      monthly_summary: monthlySummary,
      last_6_months: last6Months,
      open_invoices_total_cents: openInvoicesTotalCents,
      monthly_account_expenses_cents: monthlyAccountExpensesCents,
      monthly_card_expenses_cents: monthlyCardExpensesCents,
    };
  }

  getExpenseAnalytics(filter: ExpenseAnalyticsFilter): ExpenseAnalyticsResponse {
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
      .all(param) as Array<{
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
