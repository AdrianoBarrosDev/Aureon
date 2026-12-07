import { apiClient } from '../../../services/api-client';
import type {
  SpendingAnalyticsData,
  SpendingAnalyticsFilter,
  SpendingAnalyticsMode,
} from '../../../components/common/SpendingAnalyticsSection';
import type {
  CreateExpensePayload,
  CreateIncomePayload,
  DeleteRecurrenceScope,
  Expense,
  FinanceListFilters,
  FinanceSummary,
  FinancialCategory,
  Income,
  UpdateExpensePayload,
  UpdateIncomePayload,
} from '../types';

function buildQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export const financeApi = {
  getCategories: (type?: 'income' | 'expense') =>
    apiClient.get<FinancialCategory[]>(`/api/v1/finance/categories${buildQuery({ type })}`),

  getIncomes: (filters: FinanceListFilters = {}) =>
    apiClient.get<Income[]>(
      `/api/v1/finance/incomes${buildQuery({
        startDate: filters.startDate,
        endDate: filters.endDate,
        categoryId: filters.categoryId,
      })}`,
    ),

  createIncome: (payload: CreateIncomePayload) =>
    apiClient.post<Income>('/api/v1/finance/incomes', payload),

  updateIncome: (id: string, payload: UpdateIncomePayload) =>
    apiClient.put<Income>(`/api/v1/finance/incomes/${id}`, payload),

  deleteIncome: (id: string, scope: DeleteRecurrenceScope = 'single') =>
    apiClient.delete<{ deleted: boolean }>(`/api/v1/finance/incomes/${id}?scope=${scope}`),

  getExpenses: (filters: FinanceListFilters = {}) =>
    apiClient.get<Expense[]>(
      `/api/v1/finance/expenses${buildQuery({
        startDate: filters.startDate,
        endDate: filters.endDate,
        categoryId: filters.categoryId,
      })}`,
    ),

  createExpense: (payload: CreateExpensePayload) =>
    apiClient.post<Expense>('/api/v1/finance/expenses', payload),

  updateExpense: (id: string, payload: UpdateExpensePayload) =>
    apiClient.put<Expense>(`/api/v1/finance/expenses/${id}`, payload),

  deleteExpense: (id: string, scope: DeleteRecurrenceScope = 'single') =>
    apiClient.delete<{ deleted: boolean }>(`/api/v1/finance/expenses/${id}?scope=${scope}`),

  getSummary: (year: number, month: number) =>
    apiClient.get<FinanceSummary>(`/api/v1/finance/summary${buildQuery({ year, month })}`),

  getExpenseAnalytics: (filter: SpendingAnalyticsFilter) =>
    apiClient.get<
      SpendingAnalyticsData & { mode: SpendingAnalyticsMode; year: number; month?: number }
    >(
      `/api/v1/finance/expenses/analytics${buildQuery({
        mode: filter.mode,
        year: filter.year,
        month: filter.mode === 'month' ? filter.month : undefined,
      })}`,
    ),
};
