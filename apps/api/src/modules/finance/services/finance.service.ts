import type { DatabaseSync } from 'node:sqlite';
import { AppError } from '../../../core/errors/app-error.js';
import {
  calculateAvailableCash,
  calculateMonthlySummary,
} from '../../../core/financial-engine/cash-flow.js';
import type { AvailableCashResult, MonthlySummaryResult } from '../../../core/financial-engine/types.js';
import { getDatabase, runTransaction } from '../../../database/connection.js';
import {
  CashTransactionRepository,
  type CashTransactionFilterOptions,
} from '../repositories/cash-transaction.repository.js';
import {
  CategoryRepository,
  type CreateCategoryDTO,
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
import type {
  CashTransaction,
  CategoryType,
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

export class FinanceService {
  private readonly categoryRepo: CategoryRepository;
  private readonly incomeRepo: IncomeRepository;
  private readonly expenseRepo: ExpenseRepository;
  private readonly cashTransactionRepo: CashTransactionRepository;

  constructor(private readonly db: DatabaseSync = getDatabase()) {
    this.categoryRepo = new CategoryRepository(db);
    this.incomeRepo = new IncomeRepository(db);
    this.expenseRepo = new ExpenseRepository(db);
    this.cashTransactionRepo = new CashTransactionRepository(db);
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

  listCategories(type?: CategoryType): FinancialCategory[] {
    if (type) {
      return this.categoryRepo.findByType(type);
    }
    return this.categoryRepo.findAll();
  }

  createCategory(dto: CreateCategoryDTO): FinancialCategory {
    return this.categoryRepo.create(dto);
  }

  deleteCategory(id: string): void {
    const existing = this.categoryRepo.findById(id);
    if (!existing) {
      throw AppError.notFound('Categoria financeira não encontrada', 'CATEGORY_NOT_FOUND');
    }
    try {
      this.categoryRepo.delete(id);
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('FOREIGN KEY constraint failed')) {
        throw AppError.conflict(
          'Categoria possui lançamentos vinculados e não pode ser excluída',
          'CATEGORY_IN_USE',
        );
      }
      throw error;
    }
  }

  // --- Incomes ---

  listIncomes(filters: IncomeFilterOptions = {}): Income[] {
    if (!filters.startDate && !filters.endDate && !filters.categoryId) {
      return this.incomeRepo.findAll();
    }
    return this.incomeRepo.findByPeriod(filters.startDate, filters.endDate, filters.categoryId);
  }

  createIncome(dto: CreateIncomeDTO): Income {
    this.assertCategoryExists(dto.category_id, 'income');

    return runTransaction(() => {
      const income = this.incomeRepo.create(dto);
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

  deleteIncome(id: string): void {
    const existing = this.incomeRepo.findById(id);
    if (!existing) {
      throw AppError.notFound('Rendimento não encontrado', 'INCOME_NOT_FOUND');
    }

    runTransaction(() => {
      this.cashTransactionRepo.deleteByReference('income', id);
      this.incomeRepo.delete(id);
    }, this.db);
  }

  // --- Expenses ---

  listExpenses(filters: ExpenseFilterOptions = {}): Expense[] {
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

    return runTransaction(() => {
      const expense = this.expenseRepo.create(dto);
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

      // Remove lançamento anterior e recria apenas se estiver paga (RN-005)
      this.cashTransactionRepo.deleteByReference('expense', id);
      if (updated.payment_status === 'paid') {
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

  deleteExpense(id: string): void {
    const existing = this.expenseRepo.findById(id);
    if (!existing) {
      throw AppError.notFound('Despesa não encontrada', 'EXPENSE_NOT_FOUND');
    }

    runTransaction(() => {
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

  getSummary(year?: number, month?: number): FinanceSummaryResponse {
    const now = new Date();
    const targetYear = year ?? now.getUTCFullYear();
    const targetMonth = month ?? now.getUTCMonth() + 1;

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

    const availableCash = calculateAvailableCash(allIncomes, paidExpenses, deposits, withdrawals);
    const monthlySummary = calculateMonthlySummary(allIncomes, allExpenses, {
      year: targetYear,
      month: targetMonth,
    });

    const last6Months: MonthlyChartPoint[] = [];
    for (let offset = 5; offset >= 0; offset--) {
      const date = new Date(Date.UTC(targetYear, targetMonth - 1 - offset, 1));
      const y = date.getUTCFullYear();
      const m = date.getUTCMonth() + 1;
      const summary = calculateMonthlySummary(allIncomes, allExpenses, { year: y, month: m });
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

    return {
      available_cash: availableCash,
      monthly_summary: monthlySummary,
      last_6_months: last6Months,
    };
  }
}
